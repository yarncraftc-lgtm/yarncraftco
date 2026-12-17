import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deserializeSettings } from "@/lib/serializers";
import { verifyPolarWebhookSignature } from "@/lib/gateways";
import { updateOrderFromWebhook, type PaymentStatus } from "@/lib/payments";

type PolarWebhookEvent = {
  type?: string;
  data?: {
    id?: string;
    status?: string;
    paid?: boolean;
    metadata?: { orderNumber?: string };
    checkout?: {
      id?: string;
      metadata?: { orderNumber?: string };
    };
  };
};

export async function POST(request: Request) {
  const rawBody = await request.text();
  const webhookId = request.headers.get("webhook-id");
  const webhookTimestamp = request.headers.get("webhook-timestamp");
  const webhookSignature = request.headers.get("webhook-signature");

  const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const polarConfig =
    (settings?.payment?.polar as Record<string, unknown> | undefined) ?? {};

  const webhookSecret =
    (typeof polarConfig.webhookSecret === "string" && polarConfig.webhookSecret) ||
    (typeof settings?.payment?.polarWebhookSecret === "string" &&
      settings.payment.polarWebhookSecret) ||
    process.env.POLAR_WEBHOOK_SECRET ||
    "";

  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Polar.sh webhook secret not configured" },
      { status: 503 },
    );
  }

  const isValid = verifyPolarWebhookSignature({
    rawBody,
    webhookId,
    webhookTimestamp,
    webhookSignature,
    webhookSecret,
  });

  if (!isValid) {
    return NextResponse.json({ error: "Invalid Polar.sh webhook signature" }, { status: 401 });
  }

  let event: PolarWebhookEvent;
  try {
    event = JSON.parse(rawBody) as PolarWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventType = event.type ?? "";
  const data = event.data;
  const orderNumber = data?.metadata?.orderNumber ?? data?.checkout?.metadata?.orderNumber;

  if (!orderNumber) {
    return NextResponse.json({ received: true, ignored: true }, { status: 202 });
  }

  let status: PaymentStatus | null = null;
  if (eventType === "order.paid") {
    status = "paid";
  } else if (eventType === "order.created" && data?.paid === true) {
    status = "paid";
  } else if (eventType === "checkout.updated") {
    if (data?.status === "succeeded") {
      status = "paid";
    } else if (data?.status === "expired") {
      status = "expired";
    } else if (data?.status === "failed") {
      status = "failed";
    }
  } else if (eventType === "order.refunded") {
    status = "refunded";
  }

  if (!status) {
    return NextResponse.json({ received: true, ignored: true }, { status: 202 });
  }

  try {
    await updateOrderFromWebhook({
      orderNumber,
      status,
      gateway: "polar",
      eventKey: webhookId ? `polar:${webhookId}` : data?.id ? `polar:${eventType}:${data.id}` : undefined,
      signatureValid: true,
      rawPayload: rawBody,
      paymentReference: data?.id ?? data?.checkout?.id,
    });
    return NextResponse.json({ received: true }, { status: 202 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to process Polar.sh webhook" },
      { status: 400 },
    );
  }
}
