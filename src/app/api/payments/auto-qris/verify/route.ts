import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCachedSettings } from "@/lib/settings-cache";
import { findMatchingAutoQrisNotification } from "@/lib/auto-qris";
import { updateOrderFromWebhook } from "@/lib/payments";
import { safeCompareStrings } from "@/lib/tokens";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const verifySchema = z.object({
  orderNumber: z.string().min(1),
  accessToken: z.string().min(1),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`autoqris-verify:${ip}`, { limit: 25, windowMs: 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan verifikasi. Tunggu sebentar." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const json = await request.json().catch(() => undefined);
  const parsed = verifySchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { orderNumber, accessToken } = parsed.data;

  const order = await prisma.order.findUnique({ where: { orderNumber } });
  if (!order || !safeCompareStrings(order.accessToken, accessToken)) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.status === "paid") {
    return NextResponse.json({ paid: true });
  }

  if (order.status !== "pending") {
    return NextResponse.json({ paid: false, status: order.status });
  }

  if (order.expiresAt && order.expiresAt.getTime() < Date.now()) {
    const expiredUpdate = await prisma.order.updateMany({
      where: { id: order.id, status: "pending" },
      data: { status: "expired" },
    });
    if (expiredUpdate.count === 0) {
      const latest = await prisma.order.findUnique({
        where: { id: order.id },
        select: { status: true },
      });
      if (latest?.status === "paid") {
        return NextResponse.json({ paid: true });
      }
    }
    return NextResponse.json({ paid: false, expired: true });
  }

  const [settings, recentClaimedEvents] = await Promise.all([
    getCachedSettings(),
    prisma.paymentEvent.findMany({
      where: { gateway: "auto-qris" },
      orderBy: { processedAt: "desc" },
      take: 250,
      select: { eventKey: true },
    }),
  ]);

  if (!settings) {
    return NextResponse.json({ error: "Store not configured" }, { status: 500 });
  }

  const autoQrisConfig = (settings.payment.autoQris as Record<string, unknown>) ?? {};
  const expectedAmountIDR = order.expectedAmountIDR ?? order.totalIDR;
  const claimedEventKeys = new Set(recentClaimedEvents.map((e) => e.eventKey));

  const match = await findMatchingAutoQrisNotification({
    config: {
      workerUrl: typeof autoQrisConfig.workerUrl === "string" ? autoQrisConfig.workerUrl : undefined,
      apiKey: typeof autoQrisConfig.apiKey === "string" ? autoQrisConfig.apiKey : undefined,
      staticQris: typeof autoQrisConfig.staticQris === "string" ? autoQrisConfig.staticQris : undefined,
      callbackUrl: typeof autoQrisConfig.callbackUrl === "string" ? autoQrisConfig.callbackUrl : undefined,
    },
    expectedAmountIDR,
    orderCreatedAt: order.createdAt,
    claimedEventKeys,
  });

  if (!match.matched || !match.notificationEventKey) {
    return NextResponse.json({ paid: false });
  }

  const result = await updateOrderFromWebhook({
    orderNumber,
    status: "paid",
    gateway: "auto-qris",
    eventKey: match.notificationEventKey,
    amountIDR: match.amountDetected,
    signatureValid: true,
    rawPayload: JSON.stringify(match.notification ?? {}),
    paymentReference: order.paymentRef ?? undefined,
    invoiceUrl: order.invoiceUrl ?? undefined,
  });

  return NextResponse.json({ paid: result.order.status === "paid" });
}
