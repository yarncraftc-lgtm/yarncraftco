import crypto from "node:crypto";
import { safeCompareStrings } from "@/lib/tokens";

export interface GatewayLineItem {
  name: string;
  priceIDR: number;
  quantity: number;
}

export async function createStripeCheckoutSession({
  secretKey,
  orderNumber,
  accessToken,
  items,
  customerEmail,
  appBaseUrl,
}: {
  secretKey: string;
  orderNumber: string;
  accessToken: string;
  items: GatewayLineItem[];
  customerEmail: string;
  appBaseUrl: string;
}) {
  if (!secretKey) {
    throw new Error("Stripe secret key is missing");
  }

  const successUrl = `${appBaseUrl}/success?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(accessToken)}`;
  const cancelUrl = `${appBaseUrl}/?checkout=cancelled`;

  const params = new URLSearchParams({
    mode: "payment",
    success_url: successUrl,
    cancel_url: cancelUrl,
    customer_email: customerEmail,
    "metadata[orderNumber]": orderNumber,
  });

  items.forEach((item, index) => {
    params.set(`line_items[${index}][price_data][currency]`, "usd");
    params.set(`line_items[${index}][price_data][product_data][name]`, item.name);
    params.set(
      `line_items[${index}][price_data][unit_amount]`,
      String(Math.round(item.priceIDR * 100)),
    );
    params.set(`line_items[${index}][quantity]`, String(item.quantity));
  });

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    signal: AbortSignal.timeout(12_000),
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  const data = (await response.json()) as {
    id?: string;
    url?: string;
    payment_intent?: string;
    error?: { message?: string };
  };

  if (!response.ok || !data.url) {
    throw new Error(data.error?.message || `Stripe checkout creation failed (${response.status})`);
  }

  return {
    sessionId: data.id ?? "",
    paymentUrl: data.url,
    paymentRef: data.payment_intent || data.id || "",
  };
}

export function verifyStripeWebhookSignature({
  rawBody,
  signatureHeader,
  webhookSecret,
  toleranceSeconds = 300,
}: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
  toleranceSeconds?: number;
}): boolean {
  if (!signatureHeader || !webhookSecret) {
    return false;
  }

  const parts = signatureHeader.split(",").map((part) => part.trim());
  let timestamp = "";
  const signatures: string[] = [];

  for (const part of parts) {
    const [key, value] = part.split("=", 2);
    if (key === "t" && value) {
      timestamp = value;
    } else if (key === "v1" && value) {
      signatures.push(value);
    }
  }

  if (!timestamp || signatures.length === 0) {
    return false;
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsNum) > toleranceSeconds) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");

  return signatures.some((sig) => safeCompareStrings(expected, sig));
}

export async function createMidtransSnapTransaction({
  serverKey,
  isProduction,
  orderNumber,
  accessToken,
  amountIDR,
  items,
  customer,
  appBaseUrl,
}: {
  serverKey: string;
  isProduction: boolean;
  orderNumber: string;
  accessToken: string;
  amountIDR: number;
  items: GatewayLineItem[];
  customer: { name: string; email: string; phone?: string };
  appBaseUrl: string;
}) {
  if (!serverKey) {
    throw new Error("Midtrans server key is missing");
  }

  const endpoint = isProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;

  const response = await fetch(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(12_000),
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: orderNumber,
        gross_amount: amountIDR,
      },
      item_details: items.map((item, index) => ({
        id: `${orderNumber}-${index + 1}`,
        price: item.priceIDR,
        quantity: item.quantity,
        name: item.name.slice(0, 50),
      })),
      customer_details: {
        first_name: customer.name,
        email: customer.email,
        phone: customer.phone ?? undefined,
      },
      callbacks: {
        finish: `${appBaseUrl}/success?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(accessToken)}`,
      },
    }),
  });

  const data = (await response.json()) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!response.ok || !data.redirect_url) {
    throw new Error(data.error_messages?.join(", ") || `Midtrans Snap failed (${response.status})`);
  }

  return {
    token: data.token ?? "",
    paymentUrl: data.redirect_url,
  };
}

export function verifyMidtransSignature({
  orderId,
  statusCode,
  grossAmount,
  serverKey,
  signatureKey,
}: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  serverKey: string;
  signatureKey: string;
}): boolean {
  if (!orderId || !statusCode || !grossAmount || !serverKey || !signatureKey) {
    return false;
  }

  const expected = crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`, "utf8")
    .digest("hex");

  return safeCompareStrings(expected, signatureKey.toLowerCase());
}

export async function createXenditInvoice({
  secretKey,
  orderNumber,
  accessToken,
  amountIDR,
  description,
  customer,
  appBaseUrl,
}: {
  secretKey: string;
  orderNumber: string;
  accessToken: string;
  amountIDR: number;
  description: string;
  customer: { name: string; email: string; phone?: string };
  appBaseUrl: string;
}) {
  if (!secretKey) {
    throw new Error("Xendit secret key is missing");
  }

  const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;

  const response = await fetch("https://api.xendit.co/v2/invoices", {
    method: "POST",
    signal: AbortSignal.timeout(12_000),
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      external_id: orderNumber,
      amount: amountIDR,
      payer_email: customer.email,
      description,
      currency: "IDR",
      customer: {
        given_names: customer.name,
        email: customer.email,
        mobile_number: customer.phone || undefined,
      },
      success_redirect_url: `${appBaseUrl}/success?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(accessToken)}`,
      failure_redirect_url: `${appBaseUrl}/?checkout=failed`,
    }),
  });

  const data = (await response.json()) as {
    id?: string;
    invoice_url?: string;
    message?: string;
  };

  if (!response.ok || !data.invoice_url) {
    throw new Error(data.message || `Xendit invoice creation failed (${response.status})`);
  }

  return {
    invoiceId: data.id ?? "",
    paymentUrl: data.invoice_url,
  };
}

export function verifyXenditWebhookToken({
  callbackTokenHeader,
  expectedToken,
}: {
  callbackTokenHeader: string | null;
  expectedToken: string;
}): boolean {
  if (!callbackTokenHeader || !expectedToken) {
    return false;
  }
  return safeCompareStrings(expectedToken, callbackTokenHeader);
}

export async function createPolarCheckoutSession({
  accessToken,
  productId,
  isSandbox,
  orderNumber,
  orderAccessToken,
  amountIDR,
  currency = "usd",
  customer,
  appBaseUrl,
}: {
  accessToken: string;
  productId: string;
  isSandbox: boolean;
  orderNumber: string;
  orderAccessToken: string;
  amountIDR: number;
  currency?: string;
  idrPerUsd?: number;
  customer: { name: string; email: string };
  appBaseUrl: string;
}) {
  if (!accessToken) {
    throw new Error("Polar.sh access token is missing");
  }
  if (!productId) {
    throw new Error("Polar.sh product ID is missing");
  }

  const baseUrl = isSandbox
    ? "https://sandbox-api.polar.sh/v1/checkouts/"
    : "https://api.polar.sh/v1/checkouts/";

  const normalizedCurrency = currency.trim().toLowerCase() || "usd";
  // Store prices are in whole USD dollars (convert to cents, minimum 50 cents = $0.50)
  const amountCents = Math.max(50, Math.round(amountIDR * 100));

  const successUrl = `${appBaseUrl}/success?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(orderAccessToken)}&checkout_id={CHECKOUT_ID}`;

  const response = await fetch(baseUrl, {
    method: "POST",
    signal: AbortSignal.timeout(12_000),
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      products: [productId],
      prices: {
        [productId]: [
          {
            amount_type: "fixed",
            price_amount: amountCents,
            price_currency: normalizedCurrency,
          },
        ],
      },
      success_url: successUrl,
      customer_email: customer.email,
      customer_name: customer.name,
      metadata: {
        orderNumber,
      },
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    url?: string;
    detail?: string | Array<{ msg?: string }>;
    error_description?: string;
  };

  if (!response.ok || !data.url) {
    const detail =
      typeof data.detail === "string"
        ? data.detail
        : Array.isArray(data.detail)
          ? data.detail.map((d) => d.msg).filter(Boolean).join(", ")
          : data.error_description;
    throw new Error(detail || `Polar.sh checkout creation failed (${response.status})`);
  }

  return {
    checkoutId: data.id ?? "",
    paymentUrl: data.url,
  };
}

export function verifyPolarWebhookSignature({
  rawBody,
  webhookId,
  webhookTimestamp,
  webhookSignature,
  webhookSecret,
  toleranceSeconds = 300,
}: {
  rawBody: string;
  webhookId: string | null;
  webhookTimestamp: string | null;
  webhookSignature: string | null;
  webhookSecret: string;
  toleranceSeconds?: number;
}): boolean {
  if (!webhookId || !webhookTimestamp || !webhookSignature || !webhookSecret) {
    return false;
  }

  const tsNum = Number(webhookTimestamp);
  if (!Number.isFinite(tsNum)) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsNum) > toleranceSeconds) {
    return false;
  }

  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const candidateSecrets: Buffer[] = [Buffer.from(webhookSecret, "utf8")];
  if (webhookSecret.startsWith("whsec_")) {
    candidateSecrets.push(Buffer.from(webhookSecret.slice("whsec_".length), "base64"));
  }

  const providedSignatures = webhookSignature
    .split(" ")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [version, sig] = part.split(",", 2);
      return version === "v1" && sig ? sig : null;
    })
    .filter((sig): sig is string => Boolean(sig));

  if (providedSignatures.length === 0) {
    return false;
  }

  for (const key of candidateSecrets) {
    const expected = crypto
      .createHmac("sha256", key)
      .update(signedContent, "utf8")
      .digest("base64");
    if (providedSignatures.some((sig) => safeCompareStrings(expected, sig))) {
      return true;
    }
  }

  return false;
}
