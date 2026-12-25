import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  fetchMediaObjectFromB2,
  isB2EnvConfigured,
  uploadMediaObjectToB2,
} from "@/lib/storage";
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

function imageResponse(
  body: Buffer,
  contentType: string,
  etag: string,
  fileName: string,
) {
  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(body.byteLength),
      ETag: etag,
      ...CACHE_HEADERS,
      "Content-Disposition": `inline; filename="${fileName.replace(/"/g, "")}"`,
    },
  });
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

  const thumbKey = `media-thumbs/${id}-w${targetWidth}.webp`;
  const b2Ready = isB2EnvConfigured();

  // FAST PATH 1: Serve pre-generated WebP thumbnail straight from Backblaze B2.
  // Zero MongoDB Atlas roundtrip, zero sharp CPU — ideal for high-traffic scaling.
  if (b2Ready) {
    if (targetWidth < 1200) {
      const thumbBuf = await fetchMediaObjectFromB2(thumbKey);
      if (thumbBuf && thumbBuf.byteLength > 0) {
        return imageResponse(thumbBuf, "image/webp", etag, `${id}-w${targetWidth}.webp`);
      }
    }

    // FAST PATH 2: Fetch original straight from Backblaze B2 (zero MongoDB Atlas roundtrip).
    const originalFromB2 = await fetchMediaObjectFromB2(`media/${id}`);
    if (originalFromB2 && originalFromB2.byteLength > 0) {
      if (targetWidth < 1200) {
        try {
          const sharp = (await import("sharp")).default;
          const resized = await sharp(originalFromB2)
            .rotate()
            .resize({ width: targetWidth, withoutEnlargement: true })
            .webp({ quality: targetWidth <= 480 ? 74 : 78 })
            .toBuffer();
          // Persist resized thumbnail to B2 for instant future serves across cold starts/redeploys
          await uploadMediaObjectToB2(thumbKey, resized, "image/webp").catch(() => undefined);
          return imageResponse(resized, "image/webp", etag, `${id}-w${targetWidth}.webp`);
        } catch {
          return imageResponse(originalFromB2, "image/webp", etag, `${id}.webp`);
        }
      }
      return imageResponse(originalFromB2, "image/webp", etag, `${id}.webp`);
    }
  }

  // FALLBACK PATH: Legacy binary stored directly in database (only hit if missing in B2).
  const asset = await prisma.mediaAsset.findUnique({
    where: { id },
    select: { mimeType: true, data: true, fileName: true },
  });

  if (!asset || asset.data.byteLength === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let outputBuffer: Buffer = Buffer.from(asset.data);
  let contentType = asset.mimeType;

  if (contentType !== "image/gif" && (targetWidth < 1200 || contentType !== "image/webp")) {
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

  return imageResponse(outputBuffer, contentType, etag, asset.fileName);
}
