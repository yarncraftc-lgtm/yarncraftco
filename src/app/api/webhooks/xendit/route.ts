import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deserializeSettings } from "@/lib/serializers";
import { verifyXenditWebhookToken } from "@/lib/gateways";
import { updateOrderFromWebhook, type PaymentStatus } from "@/lib/payments";

type XenditPayload = {
  id?: string;
  external_id?: string;
  status?: string;
  amount?: number;
  paid_amount?: number;
  invoice_url?: string;
  data?: {
    id?: string;
    external_id?: string;
    status?: string;
    amount?: number;
    paid_amount?: number;
    invoice_url?: string;
  };
};

export async function POST(request: Request) {
  const rawBody = await request.text();
  const callbackToken = request.headers.get("x-callback-token");

  const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const expectedToken =
    process.env.XENDIT_WEBHOOK_TOKEN ||
    process.env.XENDIT_WEBHOOK_SECRET ||
    (typeof settings?.payment?.xenditWebhookToken === "string"
      ? settings.payment.xenditWebhookToken
      : typeof settings?.payment?.xenditWebhookSecret === "string"
        ? settings.payment.xenditWebhookSecret
        : "");

  if (!expectedToken) {
    return NextResponse.json({ error: "Xendit webhook not configured" }, { status: 503 });
  }

  if (!verifyXenditWebhookToken({ callbackTokenHeader: callbackToken, expectedToken })) {
    return NextResponse.json({ error: "Invalid callback token" }, { status: 401 });
  }

  let payload: XenditPayload;
  try {
    payload = JSON.parse(rawBody || "{}") as XenditPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const data = payload.data ?? payload;
  const orderNumber = data.external_id ?? "";
  const rawStatus = (data.status ?? "").toUpperCase();

  const statusMap: Record<string, PaymentStatus> = {
    PAID: "paid",
    SETTLED: "paid",
    PENDING: "pending",
    EXPIRED: "expired",
    FAILED: "failed",
    VOIDED: "failed",
  };

  const status = statusMap[rawStatus];
  if (!orderNumber || !status) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const amountVal = data.paid_amount ?? data.amount;
  const amountIDR = typeof amountVal === "number" ? Math.round(amountVal) : undefined;
  const eventKey = `xendit:${data.id ?? orderNumber}:${rawStatus}`;

  try {
    await updateOrderFromWebhook({
      orderNumber,
      status,
      gateway: "xendit",
      eventKey,
      amountIDR,
      signatureValid: true,
      rawPayload: rawBody,
      paymentReference: data.id,
      invoiceUrl: data.invoice_url,
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to process webhook" },
      { status: 400 },
    );
  }
}
