import { getAppBaseUrl } from "@/lib/env";
import { safeCompareStrings } from "@/lib/tokens";

interface AutoQrisConfig {
  workerUrl?: string;
  apiKey?: string;
  staticQris?: string;
  callbackUrl?: string;
  productDetails?: string;
  expiryPeriod?: number;
}

interface GenerateAutoQrisParams {
  config: AutoQrisConfig;
  orderNumber: string;
  amount: number;
}

export interface AutoQrisInvoice {
  orderReference: string;
  dynamicQris: string;
  originalAmount: string;
  uniqueAmount: string;
  combinedAmount: string;
  amountForPayment: string;
  instructions?: {
    customer?: string;
    system?: string;
  };
  timestamp?: string;
}

export interface AutoQrisNotification {
  id?: string | number;
  amount_detected?: string | number | null;
  timestamp?: string;
  created_at?: string;
  order_reference?: string;
  orderRef?: string;
}

interface AutoQrisNotificationResponse {
  success?: boolean;
  data?: AutoQrisNotification[];
}

function sanitizeBaseUrl(url: string | undefined) {
  if (!url) return undefined;
  return url.replace(/\/$/, "");
}

function getWorkerUrl(config: AutoQrisConfig) {
  return sanitizeBaseUrl(config.workerUrl || process.env.AUTOQRIS_WORKER_URL || "");
}

function getApiKey(config: AutoQrisConfig) {
  return config.apiKey || process.env.AUTOQRIS_API_KEY || "";
}

function getStaticQris(config: AutoQrisConfig) {
  return config.staticQris || process.env.AUTOQRIS_STATIC_QRIS || "";
}

function getCallbackUrl(config: AutoQrisConfig) {
  const base =
    config.callbackUrl ||
    process.env.AUTOQRIS_CALLBACK_URL ||
    `${getAppBaseUrl()}/api/webhooks/auto-qris`;
  return base.replace(/\/$/, "");
}

export async function generateAutoQrisInvoice({
  config,
  orderNumber,
  amount,
}: GenerateAutoQrisParams): Promise<AutoQrisInvoice> {
  const workerUrl = getWorkerUrl(config);
  const apiKey = getApiKey(config);
  const staticQris = getStaticQris(config);

  if (!workerUrl) {
    throw new Error("Auto QRIS worker URL is missing");
  }
  if (!apiKey) {
    throw new Error("Auto QRIS API key is missing");
  }
  if (!staticQris) {
    throw new Error("Auto QRIS static QRIS code is missing");
  }

  const callbackUrl = getCallbackUrl(config);

  const response = await fetch(`${workerUrl}/qris/generate-for-order`, {
    method: "POST",
    signal: AbortSignal.timeout(12_000),
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      staticQRIS: staticQris,
      originalAmount: String(amount),
      orderRef: orderNumber,
      callbackUrl,
    }),
  });

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Auto QRIS invoice request failed: ${response.status} ${raw}`);
  }

  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`Unexpected Auto QRIS response: ${raw}`);
  }

  if (!data.success) {
    throw new Error(String(data.message ?? "Auto QRIS request failed"));
  }

  return {
    orderReference: String(data.order_reference ?? orderNumber),
    dynamicQris: String(data.dynamic_qris ?? ""),
    originalAmount: String(data.original_amount ?? String(amount)),
    uniqueAmount: String(data.unique_amount ?? "0"),
    combinedAmount: String(data.combined_amount ?? data.amount_for_payment ?? String(amount)),
    amountForPayment: String(data.amount_for_payment ?? data.combined_amount ?? String(amount)),
    instructions: data.instructions as AutoQrisInvoice["instructions"],
    timestamp: String(data.timestamp ?? ""),
  };
}

export interface AutoQrisMatchResult {
  matched: boolean;
  notificationEventKey?: string;
  amountDetected?: number;
  notification?: AutoQrisNotification;
}

/**
 * Fetches recent notifications from Auto QRIS worker and matches strictly against
 * server-side expected amount and unclaimed notifications.
 */
export async function findMatchingAutoQrisNotification({
  config,
  expectedAmountIDR,
  orderCreatedAt,
  claimedEventKeys,
  limit = 20,
}: {
  config: AutoQrisConfig;
  expectedAmountIDR: number;
  orderCreatedAt: Date;
  claimedEventKeys: Set<string>;
  limit?: number;
}): Promise<AutoQrisMatchResult> {
  const workerUrl = getWorkerUrl(config);
  const apiKey = getApiKey(config);

  if (!workerUrl) {
    throw new Error("Auto QRIS worker URL is missing");
  }
  if (!apiKey) {
    throw new Error("Auto QRIS API key is missing");
  }

  const response = await fetch(`${workerUrl}/notifications?limit=${limit}`, {
    signal: AbortSignal.timeout(12_000),
    headers: {
      "X-API-Key": apiKey,
    },
  });

  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Auto QRIS notifications failed: ${response.status} ${raw}`);
  }

  let data: AutoQrisNotificationResponse = {};
  try {
    data = JSON.parse(raw) as AutoQrisNotificationResponse;
  } catch {
    throw new Error(`Unexpected Auto QRIS notifications response: ${raw}`);
  }

  if (!Array.isArray(data.data)) {
    return { matched: false };
  }

  const orderMinTs = orderCreatedAt.getTime() - 60_000;

  for (let idx = 0; idx < data.data.length; idx++) {
    const item = data.data[idx];
    const rawAmount = String(item.amount_detected ?? "").replace(/[^0-9]/g, "");
    const detected = Number(rawAmount);
    if (!Number.isFinite(detected) || detected !== expectedAmountIDR) {
      continue;
    }

    const itemTsStr = item.timestamp ?? item.created_at;
    if (itemTsStr) {
      const itemTs = Date.parse(itemTsStr);
      if (Number.isFinite(itemTs) && itemTs < orderMinTs) {
        continue;
      }
    }

    const notifId = item.id !== undefined ? String(item.id) : `${itemTsStr ?? "notime"}-${detected}-${idx}`;
    const eventKey = `auto-qris:notif:${notifId}`;
    if (claimedEventKeys.has(eventKey)) {
      continue;
    }

    return {
      matched: true,
      notificationEventKey: eventKey,
      amountDetected: detected,
      notification: item,
    };
  }

  return { matched: false };
}

export function verifyAutoQrisWebhookSecret(request: Request, configSecret?: string): boolean {
  const expected =
    configSecret ||
    process.env.AUTOQRIS_WEBHOOK_SECRET ||
    process.env.AUTOQRIS_API_KEY ||
    "";

  if (!expected) {
    return false;
  }

  const provided =
    request.headers.get("x-webhook-secret") ||
    request.headers.get("x-api-key") ||
    "";

  if (!provided) {
    return false;
  }

  return safeCompareStrings(expected, provided);
}
