import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { PrismaClient } from "@prisma/client";

/**
 * Idempotent Neon PostgreSQL -> MongoDB Atlas Migration Script
 * ------------------------------------------------------------
 * Reads a backup archive created by `scripts/neon-backup.ts` and imports
 * all 16 collections into MongoDB Atlas in dependency order, preserving
 * exact string IDs so foreign keys and `/api/media/<id>` URLs keep working.
 *
 * Usage:
 *   1. Swap active schema & generate MongoDB Prisma client:
 *        cp prisma/schema.mongodb.prisma prisma/schema.prisma
 *        npx prisma generate
 *        npx prisma db push
 *   2. Dry run (verify archive & counts without writing):
 *        DATABASE_URL="mongodb+srv://..." npx tsx scripts/migrate-neon-to-mongodb.ts --dry-run
 *   3. Import data:
 *        DATABASE_URL="mongodb+srv://..." npx tsx scripts/migrate-neon-to-mongodb.ts
 *   4. Optional binary import (skips any blob > 15 MB for MongoDB doc limit safety):
 *        DATABASE_URL="mongodb+srv://..." npx tsx scripts/migrate-neon-to-mongodb.ts --with-binaries
 */

const MAX_MONGO_BINARY_BYTES = 15 * 1024 * 1024; // Safety margin below 16 MB BSON limit

function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^([^#=\s]+)=(.*)$/);
      if (!match) continue;
      const key = match[1];
      const value = match[2].replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = value;
    }
  }
}

loadEnv();

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const withBinaries = args.includes("--with-binaries");
const fileArgIdx = args.indexOf("--file");
const explicitFile = fileArgIdx >= 0 ? args[fileArgIdx + 1] : undefined;

function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  return new Date(String(value));
}

function toOptDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  return new Date(String(value));
}

function findLatestBackup(): string {
  const backupsDir = path.resolve(process.cwd(), "backups");
  if (!fs.existsSync(backupsDir)) {
    throw new Error("backups/ directory not found. Run `npm run db:backup:neon` first.");
  }
  const files = fs
    .readdirSync(backupsDir)
    .filter((f) => /^neon-full-data-.*\.json\.gz$/.test(f))
    .sort()
    .reverse();
  if (files.length === 0) {
    throw new Error("No neon-full-data-*.json.gz archive found in backups/.");
  }
  return path.join(backupsDir, files[0]);
}

function findMatchingBinaryDir(archivePath: string): string | null {
  const base = path.basename(archivePath).replace(/^neon-full-data-/, "").replace(/\.json\.gz$/, "");
  const candidate = path.join(path.dirname(archivePath), `neon-binaries-${base}`);
  return fs.existsSync(candidate) ? candidate : null;
}

type AnyRecord = Record<string, unknown>;

async function main() {
  const dbUrl = process.env.MONGODB_URI || process.env.DATABASE_URL || "";
  if (!dryRun && !dbUrl.startsWith("mongodb://") && !dbUrl.startsWith("mongodb+srv://")) {
    throw new Error(
      "MONGODB_URI / DATABASE_URL must start with mongodb:// or mongodb+srv:// when writing to MongoDB Atlas.",
    );
  }

  const archivePath = explicitFile ? path.resolve(process.cwd(), explicitFile) : findLatestBackup();
  console.log(`Reading backup archive: ${archivePath}`);

  const rawJson = gunzipSync(fs.readFileSync(archivePath)).toString("utf8");
  const snapshot = JSON.parse(rawJson) as {
    version: number;
    exportedAt: string;
    counts: Record<string, number>;
    data: Record<string, AnyRecord[]>;
  };

  console.log(`Backup exportedAt: ${snapshot.exportedAt}`);
  console.log("Record counts:", snapshot.counts);

  const binDir = withBinaries ? findMatchingBinaryDir(archivePath) : null;
  if (withBinaries && !binDir) {
    console.warn("WARNING: --with-binaries passed, but matching neon-binaries-* folder not found. Importing empty data buffers.");
  }

  if (dryRun) {
    console.log("\nDry run complete — archive is valid and ready for MongoDB Atlas import.");
    return;
  }

  const prisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });

  try {
    const d = snapshot.data;

    // 1. Users
    console.log(`Migrating users (${d.users?.length ?? 0})...`);
    for (const u of d.users ?? []) {
      await prisma.user.upsert({
        where: { id: String(u.id) },
        create: {
          id: String(u.id),
          name: (u.name as string | null) ?? null,
          email: String(u.email),
          emailVerified: toOptDate(u.emailVerified),
          hashedPassword: (u.hashedPassword as string | null) ?? null,
          role: (u.role as "ADMIN" | "STAFF" | "CUSTOMER") ?? "CUSTOMER",
          createdAt: toDate(u.createdAt),
          updatedAt: toDate(u.updatedAt),
        },
        update: {
          name: (u.name as string | null) ?? null,
          email: String(u.email),
          emailVerified: toOptDate(u.emailVerified),
          hashedPassword: (u.hashedPassword as string | null) ?? null,
          role: (u.role as "ADMIN" | "STAFF" | "CUSTOMER") ?? "CUSTOMER",
          updatedAt: toDate(u.updatedAt),
        },
      });
    }

    // 2. Accounts & Sessions & VerificationTokens
    console.log(`Migrating accounts (${d.accounts?.length ?? 0}) & sessions (${d.sessions?.length ?? 0})...`);
    for (const a of d.accounts ?? []) {
      await prisma.account.upsert({
        where: { id: String(a.id) },
        create: {
          id: String(a.id),
          userId: String(a.userId),
          type: String(a.type),
          provider: String(a.provider),
          providerAccountId: String(a.providerAccountId),
          refresh_token: (a.refresh_token as string | null) ?? null,
          access_token: (a.access_token as string | null) ?? null,
          expires_at: (a.expires_at as number | null) ?? null,
          token_type: (a.token_type as string | null) ?? null,
          scope: (a.scope as string | null) ?? null,
          id_token: (a.id_token as string | null) ?? null,
          session_state: (a.session_state as string | null) ?? null,
          createdAt: toDate(a.createdAt),
          updatedAt: toDate(a.updatedAt),
        },
        update: { updatedAt: toDate(a.updatedAt) },
      });
    }

    for (const s of d.sessions ?? []) {
      await prisma.session.upsert({
        where: { id: String(s.id) },
        create: {
          id: String(s.id),
          sessionToken: String(s.sessionToken),
          userId: String(s.userId),
          expires: toDate(s.expires),
          createdAt: toDate(s.createdAt),
          updatedAt: toDate(s.updatedAt),
        },
        update: { expires: toDate(s.expires), updatedAt: toDate(s.updatedAt) },
      });
    }

    for (const vt of d.verificationTokens ?? []) {
      await prisma.verificationToken.upsert({
        where: { token: String(vt.token) },
        create: {
          identifier: String(vt.identifier),
          token: String(vt.token),
          expires: toDate(vt.expires),
        },
        update: { expires: toDate(vt.expires) },
      });
    }

    // 3. Settings
    console.log(`Migrating settings (${d.settings?.length ?? 0})...`);
    for (const st of d.settings ?? []) {
      await prisma.settings.upsert({
        where: { id: String(st.id) },
        create: {
          id: String(st.id),
          storeName: String(st.storeName),
          storeLogoUrl: (st.storeLogoUrl as string | null) ?? null,
          contactEmail: String(st.contactEmail),
          payment: String(st.payment),
          storage: String(st.storage),
          policy: String(st.policy),
          shopSaleEnabled: Boolean(st.shopSaleEnabled),
          shopSalePercent: Number(st.shopSalePercent ?? 0),
          shopSaleLabel: (st.shopSaleLabel as string | null) ?? null,
          shopSaleEndsAt: toOptDate(st.shopSaleEndsAt),
          createdAt: toDate(st.createdAt),
          updatedAt: toDate(st.updatedAt),
        },
        update: {
          storeName: String(st.storeName),
          storeLogoUrl: (st.storeLogoUrl as string | null) ?? null,
          contactEmail: String(st.contactEmail),
          payment: String(st.payment),
          storage: String(st.storage),
          policy: String(st.policy),
          shopSaleEnabled: Boolean(st.shopSaleEnabled),
          shopSalePercent: Number(st.shopSalePercent ?? 0),
          shopSaleLabel: (st.shopSaleLabel as string | null) ?? null,
          shopSaleEndsAt: toOptDate(st.shopSaleEndsAt),
          updatedAt: toDate(st.updatedAt),
        },
      });
    }

    // 4. Products
    console.log(`Migrating products (${d.products?.length ?? 0})...`);
    for (const p of d.products ?? []) {
      await prisma.product.upsert({
        where: { id: String(p.id) },
        create: {
          id: String(p.id),
          slug: String(p.slug),
          title: String(p.title),
          shortDescription: String(p.shortDescription),
          description: String(p.description),
          priceIDR: Number(p.priceIDR),
          salePriceIDR: p.salePriceIDR === null || p.salePriceIDR === undefined ? null : Number(p.salePriceIDR),
          images: String(p.images),
          fileKey: String(p.fileKey),
          fileName: (p.fileName as string | null) ?? null,
          fileSize: p.fileSize === null || p.fileSize === undefined ? null : Number(p.fileSize),
          fileMime: (p.fileMime as string | null) ?? null,
          seoTitle: (p.seoTitle as string | null) ?? null,
          seoDescription: (p.seoDescription as string | null) ?? null,
          viewCount: Number(p.viewCount ?? 0),
          isActive: Boolean(p.isActive),
          tags: String(p.tags),
          deletedAt: toOptDate(p.deletedAt),
          createdAt: toDate(p.createdAt),
          updatedAt: toDate(p.updatedAt),
        },
        update: {
          slug: String(p.slug),
          title: String(p.title),
          shortDescription: String(p.shortDescription),
          description: String(p.description),
          priceIDR: Number(p.priceIDR),
          salePriceIDR: p.salePriceIDR === null || p.salePriceIDR === undefined ? null : Number(p.salePriceIDR),
          images: String(p.images),
          fileKey: String(p.fileKey),
          fileName: (p.fileName as string | null) ?? null,
          fileSize: p.fileSize === null || p.fileSize === undefined ? null : Number(p.fileSize),
          fileMime: (p.fileMime as string | null) ?? null,
          seoTitle: (p.seoTitle as string | null) ?? null,
          seoDescription: (p.seoDescription as string | null) ?? null,
          viewCount: Number(p.viewCount ?? 0),
          isActive: Boolean(p.isActive),
          tags: String(p.tags),
          deletedAt: toOptDate(p.deletedAt),
          updatedAt: toDate(p.updatedAt),
        },
      });
    }

    // 5. Reviews
    console.log(`Migrating reviews (${d.reviews?.length ?? 0})...`);
    for (const r of d.reviews ?? []) {
      await prisma.review.upsert({
        where: { id: String(r.id) },
        create: {
          id: String(r.id),
          productId: String(r.productId),
          userId: (r.userId as string | null) ?? null,
          authorName: String(r.authorName),
          rating: Number(r.rating),
          comment: String(r.comment),
          isVerified: Boolean(r.isVerified),
          isApproved: Boolean(r.isApproved),
          createdAt: toDate(r.createdAt),
        },
        update: {
          rating: Number(r.rating),
          comment: String(r.comment),
          isVerified: Boolean(r.isVerified),
          isApproved: Boolean(r.isApproved),
        },
      });
    }

    // 6. Orders
    console.log(`Migrating orders (${d.orders?.length ?? 0})...`);
    for (const o of d.orders ?? []) {
      await prisma.order.upsert({
        where: { id: String(o.id) },
        create: {
          id: String(o.id),
          orderNumber: String(o.orderNumber),
          accessToken: String(o.accessToken),
          userId: (o.userId as string | null) ?? null,
          items: String(o.items),
          customer: String(o.customer),
          customerName: String(o.customerName ?? ""),
          customerEmail: String(o.customerEmail ?? ""),
          customerPhone: (o.customerPhone as string | null) ?? null,
          totalIDR: Number(o.totalIDR),
          expectedAmountIDR:
            o.expectedAmountIDR === null || o.expectedAmountIDR === undefined ? null : Number(o.expectedAmountIDR),
          uniqueAmountIDR:
            o.uniqueAmountIDR === null || o.uniqueAmountIDR === undefined ? null : Number(o.uniqueAmountIDR),
          currency: String(o.currency ?? "IDR"),
          status: (o.status as "pending" | "paid" | "failed" | "refunded" | "expired") ?? "pending",
          paymentGateway: String(o.paymentGateway),
          paymentRef: (o.paymentRef as string | null) ?? null,
          invoiceUrl: (o.invoiceUrl as string | null) ?? null,
          paidAt: toOptDate(o.paidAt),
          expiresAt: toOptDate(o.expiresAt),
          createdAt: toDate(o.createdAt),
          updatedAt: toDate(o.updatedAt),
        },
        update: {
          status: (o.status as "pending" | "paid" | "failed" | "refunded" | "expired") ?? "pending",
          paidAt: toOptDate(o.paidAt),
          updatedAt: toDate(o.updatedAt),
        },
      });
    }

    // 7. OrderItems
    console.log(`Migrating orderItems (${d.orderItems?.length ?? 0})...`);
    for (const oi of d.orderItems ?? []) {
      await prisma.orderItem.upsert({
        where: { id: String(oi.id) },
        create: {
          id: String(oi.id),
          orderId: String(oi.orderId),
          productId: String(oi.productId),
          title: String(oi.title),
          priceIDR: Number(oi.priceIDR),
          quantity: Number(oi.quantity ?? 1),
        },
        update: {
          title: String(oi.title),
          priceIDR: Number(oi.priceIDR),
          quantity: Number(oi.quantity ?? 1),
        },
      });
    }

    // 8. PaymentEvents
    console.log(`Migrating paymentEvents (${d.paymentEvents?.length ?? 0})...`);
    for (const pe of d.paymentEvents ?? []) {
      await prisma.paymentEvent.upsert({
        where: { id: String(pe.id) },
        create: {
          id: String(pe.id),
          gateway: String(pe.gateway),
          eventKey: String(pe.eventKey),
          orderId: (pe.orderId as string | null) ?? null,
          status: String(pe.status),
          amountIDR: pe.amountIDR === null || pe.amountIDR === undefined ? null : Number(pe.amountIDR),
          signatureValid: Boolean(pe.signatureValid),
          rawPayload: String(pe.rawPayload),
          processedAt: toDate(pe.processedAt),
        },
        update: { status: String(pe.status) },
      });
    }

    // 9. DownloadTokens
    console.log(`Migrating downloadTokens (${d.downloadTokens?.length ?? 0})...`);
    for (const dt of d.downloadTokens ?? []) {
      await prisma.downloadToken.upsert({
        where: { id: String(dt.id) },
        create: {
          id: String(dt.id),
          orderId: String(dt.orderId),
          productId: String(dt.productId),
          tokenHash: String(dt.tokenHash),
          expiresAt: toDate(dt.expiresAt),
          maxDownloads: Number(dt.maxDownloads ?? 3),
          timesDownloaded: Number(dt.timesDownloaded ?? 0),
          lastDownloadedAt: toOptDate(dt.lastDownloadedAt),
          createdAt: toDate(dt.createdAt),
          updatedAt: toDate(dt.updatedAt),
        },
        update: {
          timesDownloaded: Number(dt.timesDownloaded ?? 0),
          lastDownloadedAt: toOptDate(dt.lastDownloadedAt),
          updatedAt: toDate(dt.updatedAt),
        },
      });
    }

    // 10. BlogPosts
    console.log(`Migrating blogPosts (${d.blogPosts?.length ?? 0})...`);
    for (const bp of d.blogPosts ?? []) {
      await prisma.blogPost.upsert({
        where: { id: String(bp.id) },
        create: {
          id: String(bp.id),
          slug: String(bp.slug),
          title: String(bp.title),
          excerpt: String(bp.excerpt ?? ""),
          content: String(bp.content),
          coverImage: (bp.coverImage as string | null) ?? null,
          productId: (bp.productId as string | null) ?? null,
          seoTitle: (bp.seoTitle as string | null) ?? null,
          seoDescription: (bp.seoDescription as string | null) ?? null,
          isPublished: Boolean(bp.isPublished),
          publishedAt: toOptDate(bp.publishedAt),
          createdAt: toDate(bp.createdAt),
          updatedAt: toDate(bp.updatedAt),
        },
        update: {
          slug: String(bp.slug),
          title: String(bp.title),
          excerpt: String(bp.excerpt ?? ""),
          content: String(bp.content),
          coverImage: (bp.coverImage as string | null) ?? null,
          productId: (bp.productId as string | null) ?? null,
          seoTitle: (bp.seoTitle as string | null) ?? null,
          seoDescription: (bp.seoDescription as string | null) ?? null,
          isPublished: Boolean(bp.isPublished),
          publishedAt: toOptDate(bp.publishedAt),
          updatedAt: toDate(bp.updatedAt),
        },
      });
    }

    // 11. AnalyticsEvents
    console.log(`Migrating analyticsEvents (${d.analyticsEvents?.length ?? 0})...`);
    for (const ev of d.analyticsEvents ?? []) {
      await prisma.analyticsEvent.upsert({
        where: { id: String(ev.id) },
        create: {
          id: String(ev.id),
          productId: (ev.productId as string | null) ?? null,
          eventType: String(ev.eventType),
          createdAt: toDate(ev.createdAt),
        },
        update: {},
      });
    }

    // 12. AdminAuditLogs
    console.log(`Migrating adminAuditLogs (${d.adminAuditLogs?.length ?? 0})...`);
    for (const log of d.adminAuditLogs ?? []) {
      await prisma.adminAuditLog.upsert({
        where: { id: String(log.id) },
        create: {
          id: String(log.id),
          userId: (log.userId as string | null) ?? null,
          action: String(log.action),
          targetType: String(log.targetType),
          targetId: (log.targetId as string | null) ?? null,
          details: (log.details as string | null) ?? null,
          ipAddress: (log.ipAddress as string | null) ?? null,
          createdAt: toDate(log.createdAt),
        },
        update: {},
      });
    }

    // 13. MediaAsset metadata (and optional binaries < 15 MB)
    console.log(`Migrating mediaAssetMeta (${d.mediaAssetMeta?.length ?? 0})...`);
    let mediaSkippedLarge = 0;
    for (const m of d.mediaAssetMeta ?? []) {
      let data = Buffer.alloc(0);
      if (binDir) {
        const blobPath = path.join(binDir, "media", String(m.id));
        if (fs.existsSync(blobPath)) {
          const stat = fs.statSync(blobPath);
          if (stat.size <= MAX_MONGO_BINARY_BYTES) {
            data = fs.readFileSync(blobPath);
          } else {
            mediaSkippedLarge++;
            console.warn(`  Skipping oversized MediaAsset ${m.id} (${(stat.size / 1024 / 1024).toFixed(2)} MB) — keep in Backblaze B2.`);
          }
        }
      }
      await prisma.mediaAsset.upsert({
        where: { id: String(m.id) },
        create: {
          id: String(m.id),
          fileName: String(m.fileName),
          mimeType: String(m.mimeType),
          size: Number(m.size),
          data,
          createdAt: toDate(m.createdAt),
        },
        update: binDir && data.byteLength > 0 ? { data } : {},
      });
    }

    // 14. DigitalFile metadata (and optional binaries < 15 MB)
    console.log(`Migrating digitalFileMeta (${d.digitalFileMeta?.length ?? 0})...`);
    let digitalSkippedLarge = 0;
    for (const df of d.digitalFileMeta ?? []) {
      let data = Buffer.alloc(0);
      if (binDir) {
        const blobPath = path.join(binDir, "digital", String(df.id));
        if (fs.existsSync(blobPath)) {
          const stat = fs.statSync(blobPath);
          if (stat.size <= MAX_MONGO_BINARY_BYTES) {
            data = fs.readFileSync(blobPath);
          } else {
            digitalSkippedLarge++;
            console.warn(`  Skipping oversized DigitalFile ${df.id} (${(stat.size / 1024 / 1024).toFixed(2)} MB) — keep in Backblaze B2.`);
          }
        }
      }
      await prisma.digitalFile.upsert({
        where: { id: String(df.id) },
        create: {
          id: String(df.id),
          fileKey: String(df.fileKey),
          fileName: String(df.fileName),
          mimeType: String(df.mimeType),
          size: Number(df.size),
          data,
          createdAt: toDate(df.createdAt),
          updatedAt: toDate(df.updatedAt),
        },
        update: binDir && data.byteLength > 0 ? { data } : {},
      });
    }

    console.log("\nMongoDB Atlas migration completed successfully!");
    if (mediaSkippedLarge > 0 || digitalSkippedLarge > 0) {
      console.log(`Skipped oversized blobs (>15 MB): media=${mediaSkippedLarge}, digital=${digitalSkippedLarge} (store in Backblaze B2).`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("MongoDB migration failed:", err);
  process.exit(1);
});
