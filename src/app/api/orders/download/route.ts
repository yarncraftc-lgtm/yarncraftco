import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { deserializeProduct } from "@/lib/serializers";
import { getCachedSettings } from "@/lib/settings-cache";
import { openLocalAssetStream, resolveDownloadTarget } from "@/lib/storage";
import { safeCompareStrings } from "@/lib/tokens";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const requestSchema = z.object({
  orderNumber: z.string().min(1),
  accessToken: z.string().min(1),
  productId: z.string().min(1),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`order-download:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many download requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  let rawInput: Record<string, unknown> = {};
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const formData = await request.formData().catch(() => null);
    if (formData) {
      rawInput = {
        orderNumber: formData.get("orderNumber"),
        accessToken: formData.get("accessToken"),
        productId: formData.get("productId"),
      };
    }
  } else {
    rawInput = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  }

  const parsed = requestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { orderNumber, accessToken, productId } = parsed.data;

  const [order, settings] = await Promise.all([
    prisma.order.findUnique({
      where: { orderNumber },
      select: { id: true, accessToken: true, status: true },
    }),
    getCachedSettings(),
  ]);
  if (!order || !safeCompareStrings(order.accessToken, accessToken)) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.status !== "paid") {
    return NextResponse.json({ error: "Payment is not verified yet." }, { status: 403 });
  }

  const downloadToken = await prisma.downloadToken.findUnique({
    where: { orderId_productId: { orderId: order.id, productId } },
    include: { product: true },
  });

  if (!downloadToken) {
    return NextResponse.json({ error: "Download token not found." }, { status: 404 });
  }

  if (downloadToken.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ error: "Download link has expired." }, { status: 410 });
  }

  if (downloadToken.timesDownloaded >= downloadToken.maxDownloads) {
    return NextResponse.json({ error: "Download limit reached." }, { status: 410 });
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
