import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { addHours } from "date-fns";
import { deserializeSettings } from "@/lib/serializers";
import { sendOrderReceiptEmail, type DownloadEmailLink } from "@/lib/email";
import { generateOpaqueToken, hashToken } from "@/lib/tokens";
import { OrderStatus, Prisma, type Order, type Settings } from "@prisma/client";

export type PaymentStatus = "paid" | "failed" | "pending" | "refunded" | "expired";

const ALLOWED_TRANSITIONS: Record<OrderStatus, Set<OrderStatus>> = {
  pending: new Set(["pending", "paid", "failed", "expired"]),
  failed: new Set(["failed", "paid"]),
  expired: new Set(["expired", "paid"]),
  paid: new Set(["paid", "refunded"]),
  refunded: new Set(["refunded"]),
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

function scheduleBackground(task: () => Promise<void>) {
  try {
    after(async () => {
      await task().catch((error) => {
        console.error("Background task failed", error);
      });
    });
  } catch {
    // Fallback when invoked outside a Next.js request scope (e.g. tests/scripts)
    void task().catch((error) => {
      console.error("Background task failed", error);
    });
  }
}

interface PaymentUpdateParams {
  orderNumber: string;
  paymentReference?: string;
  invoiceUrl?: string;
  status: PaymentStatus;
  gateway?: string;
  eventKey?: string;
  amountIDR?: number;
  signatureValid?: boolean;
  rawPayload?: string;
  allowManualOverride?: boolean;
}

export async function updateOrderFromWebhook({
  orderNumber,
  paymentReference,
  invoiceUrl,
  status,
  gateway,
  eventKey,
  amountIDR,
  signatureValid = false,
  rawPayload = "{}",
  allowManualOverride = false,
}: PaymentUpdateParams) {
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { orderItems: true },
  });
  if (!order) {
    throw new Error("Order not found");
  }

  const targetStatus = status as OrderStatus;

  // Enforce amount check when transitioning to paid via webhook
  if (!allowManualOverride && targetStatus === "paid" && typeof amountIDR === "number") {
    const expected = order.expectedAmountIDR ?? order.totalIDR;
    if (amountIDR < expected) {
      if (eventKey) {
        await prisma.paymentEvent
          .create({
            data: {
              gateway: gateway ?? order.paymentGateway,
              eventKey,
              orderId: order.id,
              status: "amount_mismatch",
              amountIDR,
              signatureValid,
              rawPayload,
            },
          })
          .catch(() => undefined);
      }
      throw new Error("Payment amount mismatch");
    }
  }

  // Enforce state machine unless admin explicitly overrides
  if (!allowManualOverride && !canTransitionOrderStatus(order.status, targetStatus)) {
    if (eventKey) {
      await prisma.paymentEvent
        .create({
          data: {
            gateway: gateway ?? order.paymentGateway,
            eventKey,
            orderId: order.id,
            status: `ignored_${targetStatus}`,
            amountIDR: amountIDR ?? null,
            signatureValid,
            rawPayload,
          },
        })
        .catch(() => undefined);
    }
    return { order, duplicate: true };
  }

  const txResult = await prisma.$transaction(async (tx) => {
    if (eventKey) {
      try {
        await tx.paymentEvent.create({
          data: {
            gateway: gateway ?? order.paymentGateway,
            eventKey,
            orderId: order.id,
            status: targetStatus,
            amountIDR: amountIDR ?? null,
            signatureValid,
            rawPayload,
          },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          return { duplicate: true as const, updated: null, becamePaid: false };
        }
        throw err;
      }
    }

    // Re-check current status atomically inside transaction to prevent concurrent fulfillment races
    const fresh = await tx.order.findUnique({
      where: { id: order.id },
      select: { status: true, paidAt: true, paymentRef: true, invoiceUrl: true },
    });

    if (!fresh) {
      return { duplicate: true as const, updated: null, becamePaid: false };
    }

    if (!allowManualOverride && !canTransitionOrderStatus(fresh.status, targetStatus)) {
      return { duplicate: true as const, updated: null, becamePaid: false };
    }

    const becamePaid = fresh.status !== "paid" && targetStatus === "paid";

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        status: targetStatus,
        paymentRef: paymentReference ?? fresh.paymentRef,
        invoiceUrl: invoiceUrl ?? fresh.invoiceUrl,
        ...(becamePaid && !fresh.paidAt ? { paidAt: new Date() } : {}),
      },
    });

    return { duplicate: false as const, updated, becamePaid };
  });

  if (txResult.duplicate || !txResult.updated) {
    return { order, duplicate: true };
  }

  if (txResult.becamePaid) {
    const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
    const issuedLinks = await generateDownloadTokensForOrder(txResult.updated.id, {
      order: { ...txResult.updated, orderItems: order.orderItems },
      settings: settingsRecord,
    });

    // Defer email delivery so external SMTP/Resend latency never blocks gateway webhooks
    const updatedOrder = txResult.updated;
    scheduleBackground(async () => {
      await sendOrderReceiptEmail(updatedOrder.id, issuedLinks, {
        order: updatedOrder,
        settings: settingsRecord,
      });
    });
  }

  return { order: txResult.updated, duplicate: false };
}

export async function generateDownloadTokensForOrder(
  orderId: string,
  prefetched?: {
    order?: (Order & { orderItems?: Array<{ productId: string; title: string }> }) | null;
    settings?: Settings | null;
  },
) {
  const [order, settingsRecord] = await Promise.all([
    prefetched?.order
      ? Promise.resolve(prefetched.order)
      : prisma.order.findUnique({
          where: { id: orderId },
          include: { orderItems: true },
        }),
    prefetched?.settings !== undefined
      ? Promise.resolve(prefetched.settings)
      : prisma.settings.findFirst({ orderBy: { createdAt: "desc" } }),
  ]);

  if (!order) {
    return [];
  }

  const parsedItems = (() => {
    try {
      return JSON.parse(order.items) as Array<{ productId: string; title?: string }>;
    } catch {
      return [];
    }
  })();

  const rawItems =
    order.orderItems && order.orderItems.length > 0
      ? order.orderItems.map((item) => ({ productId: item.productId, title: item.title }))
      : parsedItems.map((item) => ({ productId: item.productId, title: item.title ?? "Digital Product" }));

  // Deduplicate by productId (one DownloadToken per order+product)
  const uniqueItemsMap = new Map<string, { productId: string; title: string }>();
  for (const item of rawItems) {
    if (!uniqueItemsMap.has(item.productId)) {
      uniqueItemsMap.set(item.productId, item);
    }
  }
  const items = Array.from(uniqueItemsMap.values());
  if (items.length === 0) {
    return [];
  }

  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const expiryHours = settings?.policy.downloadExpiryHours ?? Number(process.env.DOWNLOAD_EXPIRY_HOURS ?? "72");
  const maxDownloads = settings?.policy.maxDownloads ?? Number(process.env.DOWNLOAD_MAX_COUNT ?? "3");
  const expiresAt = addHours(new Date(), expiryHours);

  // Batch fetch product titles in a single query instead of N+1
  const productIds = items.map((item) => item.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, title: true },
  });
  const titleByProductId = new Map(products.map((p) => [p.id, p.title]));

  // Prepare raw tokens and upsert all download tokens in a single transaction
  const prepared = items.map((item) => {
    const rawToken = generateOpaqueToken(30);
    return {
      productId: item.productId,
      title: titleByProductId.get(item.productId) ?? item.title,
      rawToken,
      tokenHash: hashToken(rawToken),
    };
  });

  const savedTokens = await prisma.$transaction(
    prepared.map((entry) =>
      prisma.downloadToken.upsert({
        where: {
          orderId_productId: {
            orderId,
            productId: entry.productId,
          },
        },
        update: {
          tokenHash: entry.tokenHash,
          expiresAt,
        },
        create: {
          orderId,
          productId: entry.productId,
          tokenHash: entry.tokenHash,
          expiresAt,
          maxDownloads,
        },
      }),
    ),
  );

  return prepared.map((entry, idx) => {
    const saved = savedTokens[idx];
    return {
      title: entry.title,
      token: entry.rawToken,
      expiresAt: saved.expiresAt,
      remaining: Math.max(0, saved.maxDownloads - saved.timesDownloaded),
    };
  });
}

export async function resendOrderDownloadEmail(orderId: string) {
  const [order, settingsRecord] = await Promise.all([
    prisma.order.findUnique({ where: { id: orderId }, include: { orderItems: true } }),
    prisma.settings.findFirst({ orderBy: { createdAt: "desc" } }),
  ]);
  if (!order) return [];
  const issuedLinks = await generateDownloadTokensForOrder(orderId, {
    order,
    settings: settingsRecord,
  });
  await sendOrderReceiptEmail(orderId, issuedLinks, {
    order,
    settings: settingsRecord,
  });
  return issuedLinks;
}

export type { DownloadEmailLink };
