import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { SETTINGS_CACHE_TAG } from "@/lib/settings-cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  deserializeSettings,
  maskSettingsSecrets,
  mergeMaskedSecrets,
} from "@/lib/serializers";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const paymentGatewayEnum = z.enum([
  "polar",
  "stripe",
  "midtrans",
  "xendit",
  "manual-qris",
  "duitku",
  "auto-qris",
]);

const settingsSchema = z.object({
  storeName: z.string().min(1),
  storeLogoUrl: z.string().url().nullable().optional(),
  contactEmail: z.string().email(),
  payment: z
    .object({
      activeGateway: paymentGatewayEnum,
      testMode: z.boolean().optional(),
      polar: z
        .object({
          accessToken: z.string().optional(),
          productId: z.string().optional(),
          webhookSecret: z.string().optional(),
          currency: z.string().optional(),
          idrPerUsd: z.union([z.string(), z.number()]).optional(),
        })
        .optional(),
      manual: z
        .object({
          instructions: z.string().optional(),
          qrImageUrl: z.string().optional(),
        })
        .optional(),
      duitku: z
        .object({
          merchantCode: z.string().optional(),
          apiKey: z.string().optional(),
          baseUrl: z.string().optional(),
          paymentMethod: z.string().optional(),
          returnUrl: z.string().optional(),
          callbackUrl: z.string().optional(),
          productDetails: z.string().optional(),
          expiryPeriod: z.union([z.string(), z.number()]).optional(),
        })
        .optional(),
      autoQris: z
        .object({
          workerUrl: z.string().optional(),
          apiKey: z.string().optional(),
          staticQris: z.string().optional(),
          callbackUrl: z.string().optional(),
          webhookSecret: z.string().optional(),
        })
        .optional(),
    })
    .passthrough(),
  storage: z
    .object({
      provider: z.enum(["local", "b2", "s3", "r2", "supabase"]),
    })
    .passthrough(),
  policy: z.object({
    downloadExpiryHours: z.number().int().positive().default(72),
    maxDownloads: z.number().int().positive().default(3),
  }),
  shopSale: z
    .object({
      enabled: z.boolean().default(false),
      percent: z.number().int().min(0).max(90).default(0),
      label: z.string().max(120).nullable().optional(),
      endsAt: z.string().nullable().optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  if (!settings) {
    return NextResponse.json(null);
  }

  return NextResponse.json(maskSettingsSecrets(deserializeSettings(settings)));
}

export async function PUT(request: Request) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => undefined);
  const parsed = settingsSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const existing = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const existingDeserialized = existing ? deserializeSettings(existing) : null;

  const mergedPayment = existingDeserialized
    ? mergeMaskedSecrets(parsed.data.payment as Record<string, unknown>, existingDeserialized.payment)
    : parsed.data.payment;

  const mergedStorage = existingDeserialized
    ? mergeMaskedSecrets(parsed.data.storage as Record<string, unknown>, existingDeserialized.storage)
    : parsed.data.storage;

  const shopSaleEndsAt =
    parsed.data.shopSale?.endsAt && !Number.isNaN(Date.parse(parsed.data.shopSale.endsAt))
      ? new Date(parsed.data.shopSale.endsAt)
      : null;

  const data = {
    storeName: parsed.data.storeName,
    storeLogoUrl: parsed.data.storeLogoUrl ?? null,
    contactEmail: parsed.data.contactEmail,
    payment: JSON.stringify(mergedPayment),
    storage: JSON.stringify(mergedStorage),
    policy: JSON.stringify(parsed.data.policy),
    ...(parsed.data.shopSale
      ? {
          shopSaleEnabled: parsed.data.shopSale.enabled,
          shopSalePercent: parsed.data.shopSale.percent,
          shopSaleLabel: parsed.data.shopSale.label ?? null,
          shopSaleEndsAt,
        }
      : {}),
  };

  const updated = existing
    ? await prisma.settings.update({ where: { id: existing.id }, data })
    : await prisma.settings.create({ data: { id: "default-settings", ...data } });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "UPDATE_SETTINGS",
    targetType: "Settings",
    targetId: updated.id,
    details: { activeGateway: parsed.data.payment.activeGateway, storageProvider: parsed.data.storage.provider },
    ipAddress: getClientIp(request),
  });

  revalidateTag(SETTINGS_CACHE_TAG);
  revalidatePath("/");
  revalidatePath("/products/[slug]", "page");

  return NextResponse.json(maskSettingsSecrets(deserializeSettings(updated)));
}
