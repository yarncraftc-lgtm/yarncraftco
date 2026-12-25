import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchMediaObjectFromB2 } from "@/lib/storage";
import { safeIdSchema } from "@/lib/db/security";

const ALLOWED_WIDTHS = [320, 480, 640, 800, 960, 1200];

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=31536000, max-age=31536000, immutable",
  "CDN-Cache-Control": "public, s-maxage=31536000, immutable",
  "Vercel-CDN-Cache-Control": "public, s-maxage=31536000, immutable",
};

function pickTargetWidth(raw: string | null): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1200;
  for (const w of ALLOWED_WIDTHS) {
    if (parsed <= w) return w;
  }
  return 1200;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id || !safeIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const targetWidth = pickTargetWidth(request.nextUrl.searchParams.get("w"));
  const etag = `"media-${id}-w${targetWidth}"`;

  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        ...CACHE_HEADERS,
      },
    });
  }

  const asset = await prisma.mediaAsset.findUnique({
    where: { id },
    select: { mimeType: true, data: true, fileName: true },
  });

  if (!asset) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let outputBuffer: Buffer;
  if (asset.data.byteLength > 0) {
    outputBuffer = Buffer.from(asset.data);
  } else {
    const b2Buffer = await fetchMediaObjectFromB2(`media/${id}`);
    if (!b2Buffer) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    outputBuffer = b2Buffer;
  }
  let contentType = asset.mimeType;

  // Serve right-sized lightweight WebP cached at Vercel Edge CDN (0 Vercel Image quota used)
  if (contentType !== "image/gif") {
    const needsResize = targetWidth < 1200 || contentType !== "image/webp";
    if (needsResize) {
      try {
        const sharp = (await import("sharp")).default;
        outputBuffer = await sharp(outputBuffer)
          .rotate()
          .resize({ width: targetWidth, withoutEnlargement: true })
          .webp({ quality: targetWidth <= 480 ? 74 : 78 })
          .toBuffer();
        contentType = "image/webp";
      } catch {
        // Fallback to stored bytes if sharp cannot process
      }
    }
  }

  return new NextResponse(new Uint8Array(outputBuffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      ETag: etag,
      ...CACHE_HEADERS,
      "Content-Disposition": `inline; filename="${asset.fileName}"`,
    },
  });
}
