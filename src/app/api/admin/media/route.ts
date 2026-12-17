import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { isB2EnvConfigured, uploadMediaObjectToB2 } from "@/lib/storage";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export async function GET() {
  try {
    await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [assets, products] = await Promise.all([
    prisma.mediaAsset.findMany({
      select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.product.findMany({
      where: { deletedAt: null },
      select: { id: true, title: true, images: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const uploaded = assets.map((a) => ({
    id: a.id,
    url: `/api/media/${a.id}`,
    label: a.fileName,
    source: "upload" as const,
  }));

  const storeImages: Array<{ id: string; url: string; label: string; source: "store" }> = [];
  const seenUrls = new Set(uploaded.map((u) => u.url));

  for (const product of products) {
    let urls: string[] = [];
    try {
      const parsed = JSON.parse(product.images);
      if (Array.isArray(parsed)) {
        urls = parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
      }
    } catch {
      urls = [];
    }
    urls.forEach((url, idx) => {
      if (!seenUrls.has(url)) {
        seenUrls.add(url);
        storeImages.push({
          id: `${product.id}-${idx}`,
          url,
          label: urls.length > 1 ? `${product.title} (${idx + 1})` : product.title,
          source: "store",
        });
      }
    });
  }

  return NextResponse.json({
    uploaded,
    storeImages,
  });
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Image file is required." }, { status: 400 });
  }

  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return NextResponse.json(
      { error: "Only PNG, JPG, WEBP, and GIF images are supported." },
      { status: 400 },
    );
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Image must be between 1 byte and 4 MB." },
      { status: 400 },
    );
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());
  let finalBuffer: Buffer = rawBuffer;
  let finalMime = file.type;
  let cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 120) || "image.webp";

  // Automatically resize and convert uploaded images to lightweight WebP (zero Vercel Image quota needed)
  if (file.type !== "image/gif") {
    try {
      const sharp = (await import("sharp")).default;
      finalBuffer = await sharp(rawBuffer)
        .rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      finalMime = "image/webp";
      cleanName = cleanName.replace(/\.[^.]+$/, "") + ".webp";
    } catch {
      // Fallback to original buffer if sharp fails on an unusual image
    }
  }

  const useB2 = isB2EnvConfigured();
  const created = await prisma.mediaAsset.create({
    data: {
      fileName: cleanName,
      mimeType: finalMime,
      size: finalBuffer.length,
      data: useB2 ? Buffer.alloc(0) : finalBuffer,
    },
    select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true },
  });

  if (useB2) {
    try {
      await uploadMediaObjectToB2(`media/${created.id}`, finalBuffer, finalMime);
    } catch (err) {
      // Fall back to storing bytes in Postgres if B2 upload fails transiently
      console.error("Backblaze B2 media upload failed, falling back to DB:", err);
      await prisma.mediaAsset.update({
        where: { id: created.id },
        data: { data: finalBuffer },
      });
    }
  }

  await recordAdminAudit({
    userId: session.user?.id,
    action: "UPLOAD_MEDIA_IMAGE",
    targetType: "MediaAsset",
    targetId: created.id,
    details: { fileName: created.fileName, size: created.size },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json(
    {
      id: created.id,
      url: `/api/media/${created.id}`,
      fileName: created.fileName,
      size: created.size,
    },
    { status: 201 },
  );
}
