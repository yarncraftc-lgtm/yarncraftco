import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { deserializeOrder } from "@/lib/orders";
import { requireStaffSession } from "@/lib/auth-helpers";
import {
  resendOrderDownloadEmail,
  updateOrderFromWebhook,
  type PaymentStatus,
} from "@/lib/payments";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const updateSchema = z.object({
  status: z.enum(["pending", "paid", "failed", "refunded", "expired"]).optional(),
  paymentRef: z.string().optional(),
  invoiceUrl: z.string().optional(),
  resendEmail: z.boolean().optional(),
});

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json(deserializeOrder(order));
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireStaffSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const json = await request.json().catch(() => undefined);
  const parsed = updateSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const statusChangedToPaid = parsed.data.status === "paid" && order.status !== "paid";

  if (parsed.data.status || parsed.data.paymentRef !== undefined || parsed.data.invoiceUrl !== undefined) {
    await updateOrderFromWebhook({
      orderNumber: order.orderNumber,
      status: (parsed.data.status ?? order.status) as PaymentStatus,
      paymentReference: parsed.data.paymentRef ?? order.paymentRef ?? undefined,
      invoiceUrl: parsed.data.invoiceUrl ?? order.invoiceUrl ?? undefined,
      allowManualOverride: true,
    });
  }

  if (parsed.data.resendEmail && !statusChangedToPaid) {
    await resendOrderDownloadEmail(order.id).catch((error) => {
      console.error("Failed to resend email", error);
    });
  }

  await recordAdminAudit({
    userId: session.user?.id,
    action: parsed.data.resendEmail ? "RESEND_ORDER_EMAIL" : "UPDATE_ORDER",
    targetType: "Order",
    targetId: order.id,
    details: {
      orderNumber: order.orderNumber,
      status: parsed.data.status ?? order.status,
    },
    ipAddress: getClientIp(request),
  });

  const refreshed = await prisma.order.findUnique({ where: { id } });

  return NextResponse.json(refreshed ? deserializeOrder(refreshed) : null);
}
