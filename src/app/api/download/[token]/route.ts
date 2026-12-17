import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deserializeProduct } from "@/lib/serializers";
import { getCachedSettings } from "@/lib/settings-cache";
import { openLocalAssetStream, resolveDownloadTarget } from "@/lib/storage";
import { hashToken } from "@/lib/tokens";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const targetUrl = new URL(`/download/${encodeURIComponent(token)}`, request.url);
  return NextResponse.redirect(targetUrl, { status: 302 });
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`download:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many download attempts. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const { token } = await context.params;
  const tokenHash = hashToken(token);

  const [downloadToken, settings] = await Promise.all([
    prisma.downloadToken.findUnique({
      where: { tokenHash },
      include: { product: true, order: { select: { status: true } } },
    }),
    getCachedSettings(),
  ]);

  if (!downloadToken) {
    return NextResponse.json({ error: "Invalid download link." }, { status: 404 });
  }

  if (downloadToken.order.status !== "paid") {
    return NextResponse.json({ error: "Order has not been paid or was cancelled." }, { status: 403 });
  }

  if (downloadToken.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ error: "Download link has expired." }, { status: 410 });
  }

  if (downloadToken.timesDownloaded >= downloadToken.maxDownloads) {
    return NextResponse.json(
      { error: "Download limit reached. Please contact support." },
      { status: 410 },
    );
  }

  if (!settings) {
    return NextResponse.json({ error: "Store is not configured." }, { status: 500 });
  }

  // Reserve quota atomically BEFORE fetching/streaming potentially large file blobs
  const atomicUpdate = await prisma.downloadToken.updateMany({
    where: {
      id: downloadToken.id,
      timesDownloaded: { lt: downloadToken.maxDownloads },
      expiresAt: { gt: new Date() },
    },
    data: {
      timesDownloaded: { increment: 1 },
      lastDownloadedAt: new Date(),
    },
  });

  if (atomicUpdate.count === 0) {
    return NextResponse.json(
      { error: "Download limit reached or link expired." },
      { status: 410 },
    );
  }

  const product = deserializeProduct(downloadToken.product);
  const storage = settings.storage as Record<string, unknown>;

  let target;
  try {
    target = await resolveDownloadTarget(product.fileKey, storage, product.fileName);
  } catch (error) {
    console.error("Failed to resolve download target", error);
    // Roll back reserved download count if the file cannot be resolved
    await prisma.downloadToken
      .update({
        where: { id: downloadToken.id },
        data: { timesDownloaded: { decrement: 1 } },
      })
      .catch(() => undefined);
    return NextResponse.json({ error: "Product file is unavailable." }, { status: 404 });
  }

  if (target.kind === "redirect") {
    return NextResponse.redirect(target.url, { status: 303 });
  }

  const safeFileName = target.fileName.replace(/"/g, "");

  if (target.kind === "local") {
    const stream = openLocalAssetStream(target.filePath);
    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": product.fileMime || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeFileName}"`,
        "Content-Length": String(target.size),
        "Cache-Control": "private, no-store",
      },
    });
  }

  const mime = target.mimeType || product.fileMime || "application/octet-stream";
  const body = new Uint8Array(
    target.data.buffer as ArrayBuffer,
    target.data.byteOffset,
    target.data.byteLength,
  );

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${safeFileName}"`,
      "Content-Length": String(target.data.byteLength),
      "Cache-Control": "private, no-store",
    },
  });
}
