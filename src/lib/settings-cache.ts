import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { siteConfig } from "@/config/site";
import { deserializeSettings, toPublicSettings } from "@/lib/serializers";

export const SETTINGS_CACHE_TAG = "settings";

function normalizeStoreName(name: string | null | undefined): string {
  if (!name || /^sew\s*velvet$/i.test(name.trim())) {
    return siteConfig.name;
  }
  return name;
}

const fetchLatestSettingsRecord = unstable_cache(
  async () => {
    return prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  },
  ["latest-settings-record"],
  { revalidate: 60, tags: [SETTINGS_CACHE_TAG] },
);

export const getCachedSettingsRecord = cache(async () => {
  return fetchLatestSettingsRecord();
});

export const getCachedSettings = cache(async () => {
  const record = await getCachedSettingsRecord();
  return record ? deserializeSettings(record) : null;
});

export const getCachedPublicSettings = cache(async () => {
  const record = await getCachedSettingsRecord();
  const pub = toPublicSettings(record);
  if (!pub) return null;
  return {
    ...pub,
    storeName: normalizeStoreName(pub.storeName),
  };
});
