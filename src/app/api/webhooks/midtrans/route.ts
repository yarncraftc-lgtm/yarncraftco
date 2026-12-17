import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deserializeSettings } from "@/lib/serializers";
import { verifyMidtransSignature } from "@/lib/gateways";
import { updateOrderFromWebhook, type PaymentStatus } from "@/lib/payments";

type MidtransPayload = {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
  transaction_id?: string;
  pdf_url?: string;
};

export async function POST(request: Request) {
  const rawBody = await request.text();
  let payload: MidtransPayload;
  try {
    payload = JSON.parse(rawBody || "{}") as MidtransPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const serverKey =
    process.env.MIDTRANS_SERVER_KEY ||
    (typeof settings?.payment?.midtransServerKey === "string"
      ? settings.payment.midtransServerKey
      : "");

  if (!serverKey) {
    return NextResponse.json({ error: "Midtrans webhook not configured" }, { status: 503 });
  }

  const orderId = payload.order_id ?? "";
  const statusCode = payload.status_code ?? "";
  const grossAmount = payload.gross_amount ?? "";
  const signatureKey = payload.signature_key ?? "";

  const isValid = verifyMidtransSignature({
    orderId,
    statusCode,
    grossAmount,
    serverKey,
    signatureKey,
  });

  if (!isValid) {
    return NextResponse.json({ error: "Invalid Midtrans signature" }, { status: 401 });
  }

  const txStatus = (payload.transaction_status ?? "").toLowerCase();
  const fraudStatus = (payload.fraud_status ?? "").toLowerCase();

  let status: PaymentStatus | null = null;
  if (txStatus === "settlement") {
    status = "paid";
  } else if (txStatus === "capture") {
    status = fraudStatus === "challenge" ? "pending" : fraudStatus === "deny" ? "failed" : "paid";
  } else if (txStatus === "pending") {
    status = "pending";
  } else if (txStatus === "expire") {
    status = "expired";
  } else if (txStatus === "cancel" || txStatus === "deny") {
    status = "failed";
  } else if (txStatus === "refund" || txStatus === "partial_refund") {
    status = "refunded";
  }

  if (!status) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const amountIDR = Math.round(Number(grossAmount));
  const eventKey = `midtrans:${orderId}:${txStatus}:${payload.transaction_id ?? statusCode}`;

  try {
    await updateOrderFromWebhook({
      orderNumber: orderId,
      status,
      gateway: "midtrans",
      eventKey,
      amountIDR: Number.isFinite(amountIDR) ? amountIDR : undefined,
      signatureValid: true,
      rawPayload: rawBody,
      paymentReference: payload.transaction_id,
      invoiceUrl: payload.pdf_url,
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to process webhook" },
      { status: 400 },
    );
  }
}
