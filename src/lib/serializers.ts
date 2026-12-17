import type { Product, Settings } from "@prisma/client";

export type StorefrontProduct = Omit<Product, "images" | "tags"> & {
  images: string[];
  tags: string[];
};

export type PublicProduct = Omit<
  StorefrontProduct,
  "fileKey" | "fileName" | "fileSize" | "fileMime" | "deletedAt"
>;

type GenericRecord = Record<string, unknown>;

export type StoreSettings = Omit<Settings, "payment" | "storage" | "policy"> & {
  payment: GenericRecord;
  storage: GenericRecord;
  policy: GenericRecord & {
    downloadExpiryHours: number;
    maxDownloads: number;
  };
};

export type PublicSettings = {
  storeName: string;
  storeLogoUrl: string | null;
  contactEmail: string;
  activeGateway: string;
  manual: {
    instructions: string | null;
    qrImageUrl: string | null;
  };
  policy: {
    downloadExpiryHours: number;
    maxDownloads: number;
  };
  shopSale: {
    enabled: boolean;
    percent: number;
    label: string | null;
    endsAt: string | null;
  };
};

export const SECRET_MASK = "••••••••";

const SECRET_KEYS = new Set([
  "apiKey",
  "secretKey",
  "accessKey",
  "accessToken",
  "polarAccessToken",
  "polarWebhookSecret",
  "stripeKey",
  "stripeSecretKey",
  "stripeWebhookSecret",
  "midtransServerKey",
  "midtransWebhookSecret",
  "xenditApiKey",
  "xenditSecretKey",
  "xenditWebhookToken",
  "xenditWebhookSecret",
  "webhookSecret",
]);

export function deserializeProduct(product: Product): StorefrontProduct {
  return {
    ...product,
    images: safeJsonArray<string>(product.images),
    tags: safeJsonArray<string>(product.tags),
  };
}

export function toPublicProduct(product: Product | StorefrontProduct): PublicProduct {
  const normalized = Array.isArray(product.images)
    ? (product as StorefrontProduct)
    : deserializeProduct(product as Product);

  return {
    id: normalized.id,
    slug: normalized.slug,
    title: normalized.title,
    shortDescription: normalized.shortDescription,
    description: normalized.description,
    priceIDR: normalized.priceIDR,
    salePriceIDR: normalized.salePriceIDR,
    images: normalized.images,
    seoTitle: normalized.seoTitle,
    seoDescription: normalized.seoDescription,
    viewCount: normalized.viewCount,
    isActive: normalized.isActive,
    tags: normalized.tags,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
  };
}

export function serializeProductInput(product: Partial<StorefrontProduct>) {
  const { images, tags, ...rest } = product;

  return {
    ...rest,
    ...(images ? { images: JSON.stringify(images) } : {}),
    ...(tags ? { tags: JSON.stringify(tags) } : {}),
  };
}

export function deserializeSettings(settings: Settings): StoreSettings {
  const payment = safeJsonObject<GenericRecord>(settings.payment);
  const storage = safeJsonObject<GenericRecord>(settings.storage);
  const policyObject = safeJsonObject<GenericRecord>(settings.policy);

  return {
    ...settings,
    payment,
    storage,
    policy: {
      downloadExpiryHours: Number(policyObject.downloadExpiryHours ?? 72),
      maxDownloads: Number(policyObject.maxDownloads ?? 3),
      ...policyObject,
    },
  };
}

export function toPublicSettings(settings: Settings | StoreSettings | null): PublicSettings | null {
  if (!settings) {
    return null;
  }

  const normalized =
    typeof settings.payment === "string"
      ? deserializeSettings(settings as Settings)
      : (settings as StoreSettings);

  const payment = normalized.payment ?? {};
  const manual =
    typeof payment.manual === "object" && payment.manual !== null
      ? (payment.manual as GenericRecord)
      : {};

  return {
    storeName: normalized.storeName,
    storeLogoUrl: normalized.storeLogoUrl,
    contactEmail: normalized.contactEmail,
    activeGateway:
      typeof payment.activeGateway === "string" ? payment.activeGateway : "manual-qris",
    manual: {
      instructions: typeof manual.instructions === "string" ? manual.instructions : null,
      qrImageUrl: typeof manual.qrImageUrl === "string" ? manual.qrImageUrl : null,
    },
    policy: {
      downloadExpiryHours: normalized.policy.downloadExpiryHours,
      maxDownloads: normalized.policy.maxDownloads,
    },
    shopSale: {
      enabled: Boolean(normalized.shopSaleEnabled),
      percent: Number(normalized.shopSalePercent ?? 0),
      label: normalized.shopSaleLabel ?? null,
      endsAt: normalized.shopSaleEndsAt
        ? new Date(normalized.shopSaleEndsAt).toISOString()
        : null,
    },
  };
}

export function maskSettingsSecrets(settings: StoreSettings): StoreSettings {
  return {
    ...settings,
    payment: maskObjectSecrets(settings.payment),
    storage: maskObjectSecrets(settings.storage),
  };
}

export function mergeMaskedSecrets(
  incoming: GenericRecord,
  existing: GenericRecord,
): GenericRecord {
  const result: GenericRecord = {};
  for (const [key, value] of Object.entries(incoming)) {
    const prevValue = existing[key];
    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      prevValue !== null &&
      typeof prevValue === "object" &&
      !Array.isArray(prevValue)
    ) {
      result[key] = mergeMaskedSecrets(value as GenericRecord, prevValue as GenericRecord);
    } else if (SECRET_KEYS.has(key) && value === SECRET_MASK) {
      if (typeof prevValue === "string" && prevValue.length > 0) {
        result[key] = prevValue;
      }
    } else {
      result[key] = value;
    }
  }
  return result;
}

function maskObjectSecrets(obj: GenericRecord): GenericRecord {
  const result: GenericRecord = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      result[key] = maskObjectSecrets(value as GenericRecord);
    } else if (SECRET_KEYS.has(key) && typeof value === "string" && value.length > 0) {
      result[key] = SECRET_MASK;
    } else {
      result[key] = value;
    }
  }
  return result;
}

export function serializeSettingsInput(settings: Partial<StoreSettings>) {
  const { payment, storage, policy, ...rest } = settings;
  return {
    ...rest,
    ...(payment ? { payment: JSON.stringify(payment) } : {}),
    ...(storage ? { storage: JSON.stringify(storage) } : {}),
    ...(policy ? { policy: JSON.stringify(policy) } : {}),
  };
}

function safeJsonArray<T>(value: string, fallback: T[] = []) {
  try {
    const parsed = JSON.parse(value) as T[];
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeJsonObject<T extends Record<string, unknown>>(
  value: string,
  fallback: T = {} as T,
): T {
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}
