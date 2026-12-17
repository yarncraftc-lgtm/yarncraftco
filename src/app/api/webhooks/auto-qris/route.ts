import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deserializeSettings } from "@/lib/serializers";
import { verifyAutoQrisWebhookSecret } from "@/lib/auto-qris";
import { updateOrderFromWebhook } from "@/lib/payments";

type AutoQrisWebhookPayload = {
  orderRef?: string;
  orderReference?: string;
  orderNumber?: string;
  amount_detected?: string | number;
  combined_amount?: string | number;
  amount?: string | number;
  notification_id?: string | number;
  status?: string;
};

export async function POST(request: Request) {
  const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const autoQrisConfig = (settings?.payment?.autoQris as Record<string, unknown>) ?? {};
  const configuredSecret =
    (typeof autoQrisConfig.webhookSecret === "string" && autoQrisConfig.webhookSecret) ||
    (typeof autoQrisConfig.apiKey === "string" && autoQrisConfig.apiKey) ||
    undefined;

  if (!verifyAutoQrisWebhookSecret(request, configuredSecret)) {
    return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
  }

  const rawBody = await request.text();
  let payload: AutoQrisWebhookPayload;
  try {
    payload = JSON.parse(rawBody || "{}") as AutoQrisWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const orderNumber = payload.orderNumber ?? payload.orderRef ?? payload.orderReference ?? "";
  if (!orderNumber) {
    return NextResponse.json({ error: "Missing order reference" }, { status: 400 });
  }

  const rawAmount = String(
    payload.amount_detected ?? payload.combined_amount ?? payload.amount ?? "",
  ).replace(/[^0-9]/g, "");
  const amountIDR = Number(rawAmount);

  if (!Number.isFinite(amountIDR) || amountIDR <= 0) {
    return NextResponse.json({ error: "Missing or invalid amount" }, { status: 400 });
  }

  const eventKey = payload.notification_id
    ? `auto-qris:notif:${payload.notification_id}`
    : `auto-qris:webhook:${orderNumber}:${amountIDR}`;

  try {
    await updateOrderFromWebhook({
      orderNumber,
      status: "paid",
      gateway: "auto-qris",
      eventKey,
      amountIDR,
      signatureValid: true,
      rawPayload: rawBody,
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to process webhook" },
      { status: 400 },
    );
  }
}

export async function GET() {
  return NextResponse.json({ ok: true });
}
