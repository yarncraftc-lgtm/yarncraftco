import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deserializeSettings } from "@/lib/serializers";
import { updateOrderFromWebhook } from "@/lib/payments";
import { verifyDuitkuSignature } from "@/lib/duitku";

function getParam(body: Record<string, unknown>, key: string) {
  const value = body[key];
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
}

async function parseDuitkuBody(request: Request): Promise<{
  rawBody: string;
  body: Record<string, unknown>;
}> {
  const rawBody = await request.text();
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(rawBody);
    const record: Record<string, unknown> = {};
    for (const [key, value] of params.entries()) {
      record[key] = value;
    }
    return { rawBody, body: record };
  }

  try {
    const parsed = JSON.parse(rawBody || "{}");
    return {
      rawBody,
      body: typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {},
    };
  } catch {
    return { rawBody, body: {} };
  }
}

export async function POST(request: Request) {
  const { rawBody, body } = await parseDuitkuBody(request);

  const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const duitkuConfig = (settings?.payment?.duitku as Record<string, unknown>) ?? {};

  const configuredMerchantCode =
    process.env.DUITKU_MERCHANT_CODE ||
    (typeof duitkuConfig.merchantCode === "string" ? duitkuConfig.merchantCode : "");
  const apiKey =
    process.env.DUITKU_API_KEY ||
    (typeof duitkuConfig.apiKey === "string" ? duitkuConfig.apiKey : "");

  const merchantCode = getParam(body, "merchantCode") || configuredMerchantCode;
  const orderNumber = getParam(body, "merchantOrderId");
  const amount = getParam(body, "amount");
  const reference = getParam(body, "reference");
  const resultCode = getParam(body, "resultCode");
  const statusMessage = getParam(body, "statusMessage");
  const signature = getParam(body, "signature");

  if (!orderNumber || !amount || !signature) {
    return NextResponse.json({ error: "Missing required callback parameters" }, { status: 400 });
  }

  if (!configuredMerchantCode || !apiKey) {
    return NextResponse.json({ error: "Duitku webhook not configured" }, { status: 503 });
  }

  if (merchantCode !== configuredMerchantCode) {
    return NextResponse.json({ error: "Invalid merchant" }, { status: 401 });
  }

  const isValid = verifyDuitkuSignature({
    merchantCode,
    merchantOrderId: orderNumber,
    amount,
    apiKey,
    signature,
  });

  if (!isValid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const normalizedStatus =
    resultCode === "00" ? "paid" : resultCode === "01" ? "pending" : "failed";

  const parsedAmount = Math.round(Number(amount));
  const eventKey = `duitku:${orderNumber}:${resultCode}:${reference || amount}`;

  try {
    await updateOrderFromWebhook({
      orderNumber,
      paymentReference: reference || undefined,
      status: normalizedStatus,
      gateway: "duitku",
      eventKey,
      amountIDR: Number.isFinite(parsedAmount) ? parsedAmount : undefined,
      signatureValid: true,
      rawPayload: rawBody,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to process webhook";
    const statusCode = message === "Payment amount mismatch" ? 400 : 400;
    return NextResponse.json({ error: message }, { status: statusCode });
  }

  return NextResponse.json({ received: true, message: statusMessage });
}
