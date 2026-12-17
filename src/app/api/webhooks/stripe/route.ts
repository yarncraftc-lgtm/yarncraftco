import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deserializeSettings } from "@/lib/serializers";
import { verifyStripeWebhookSignature } from "@/lib/gateways";
import { updateOrderFromWebhook, type PaymentStatus } from "@/lib/payments";

type StripeEvent = {
  id?: string;
  type?: string;
  data?: {
    object?: {
      id?: string;
      metadata?: { orderNumber?: string };
      amount_total?: number;
      payment_intent?: string;
      invoice?: { hosted_invoice_url?: string };
      payment_status?: string;
    };
  };
};

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("stripe-signature");

  const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const webhookSecret =
    process.env.STRIPE_WEBHOOK_SECRET ||
    (typeof settings?.payment?.stripeWebhookSecret === "string"
      ? settings.payment.stripeWebhookSecret
      : "");

  if (!webhookSecret) {
    return NextResponse.json({ error: "Stripe webhook secret not configured" }, { status: 503 });
  }

  const isValid = verifyStripeWebhookSignature({
    rawBody,
    signatureHeader,
    webhookSecret,
  });

  if (!isValid) {
    return NextResponse.json({ error: "Invalid Stripe signature" }, { status: 401 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventType = event.type ?? "";
  const obj = event.data?.object;
  const orderNumber = obj?.metadata?.orderNumber;

  if (!orderNumber) {
    return NextResponse.json({ received: true, ignored: true });
  }

  let status: PaymentStatus | null = null;
  if (
    eventType === "checkout.session.completed" &&
    (obj?.payment_status === "paid" || !obj?.payment_status)
  ) {
    status = "paid";
  } else if (eventType === "checkout.session.async_payment_succeeded") {
    status = "paid";
  } else if (eventType === "checkout.session.expired") {
    status = "expired";
  } else if (eventType === "checkout.session.async_payment_failed") {
    status = "failed";
  } else if (eventType === "charge.refunded") {
    status = "refunded";
  }

  if (!status) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const amountIDR =
    typeof obj?.amount_total === "number" ? Math.round(obj.amount_total / 100) : undefined;

  try {
    await updateOrderFromWebhook({
      orderNumber,
      status,
      gateway: "stripe",
      eventKey: event.id ? `stripe:${event.id}` : undefined,
      amountIDR,
      signatureValid: true,
      rawPayload: rawBody,
      paymentReference: obj?.payment_intent ?? obj?.id,
      invoiceUrl: obj?.invoice?.hosted_invoice_url,
    });
    return NextResponse.json({ received: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to process webhook" },
      { status: 400 },
    );
  }
}
