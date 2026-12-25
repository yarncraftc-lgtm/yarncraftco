import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { PrismaClient } from "@prisma/client";

function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^([^#=\s]+)=(.*)$/);
      if (!match) continue;
      const key = match[1];
      const value = match[2].replace(/^["']|["']$/g, "");
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

loadEnv();

const dbUrl = process.env.DATABASE_URL || "";
if (!dbUrl.startsWith("postgres://") && !dbUrl.startsWith("postgresql://")) {
  console.error(
    "DATABASE_URL must be a PostgreSQL (Neon) connection string to run neon-backup.ts.",
  );
  process.exit(1);
}

const withBinaries = process.argv.includes("--with-binaries");
const prisma = new PrismaClient();

function sha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function main() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const backupsDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(backupsDir, { recursive: true });

  console.log("Exporting all structured tables from Neon PostgreSQL...");
  const [
    users,
    accounts,
    sessions,
    verificationTokens,
    products,
    reviews,
    orders,
    orderItems,
    paymentEvents,
    downloadTokens,
    settings,
    analyticsEvents,
    adminAuditLogs,
    blogPosts,
    mediaAssetMeta,
    digitalFileMeta,
  ] = await Promise.all([
    prisma.user.findMany(),
    prisma.account.findMany(),
    prisma.session.findMany(),
    prisma.verificationToken.findMany(),
    prisma.product.findMany(),
    prisma.review.findMany(),
    prisma.order.findMany(),
    prisma.orderItem.findMany(),
    prisma.paymentEvent.findMany(),
    prisma.downloadToken.findMany(),
    prisma.settings.findMany(),
    prisma.analyticsEvent.findMany(),
    prisma.adminAuditLog.findMany(),
    prisma.blogPost.findMany(),
    prisma.mediaAsset.findMany({
      select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true },
    }),
    prisma.digitalFile.findMany({
      select: {
        id: true,
        fileKey: true,
        fileName: true,
        mimeType: true,
        size: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const counts = {
    users: users.length,
    accounts: accounts.length,
    sessions: sessions.length,
    verificationTokens: verificationTokens.length,
    products: products.length,
    reviews: reviews.length,
    orders: orders.length,
    orderItems: orderItems.length,
    paymentEvents: paymentEvents.length,
    downloadTokens: downloadTokens.length,
    settings: settings.length,
    analyticsEvents: analyticsEvents.length,
    adminAuditLogs: adminAuditLogs.length,
    blogPosts: blogPosts.length,
    mediaAssets: mediaAssetMeta.length,
    digitalFiles: digitalFileMeta.length,
  };

  const payload = {
    version: 2,
    source: "neon-postgresql",
    brand: "YarnCraftCo",
    exportedAt: new Date().toISOString(),
    includesBinaries: withBinaries,
    counts,
    data: {
      users,
      accounts,
      sessions,
      verificationTokens,
      products,
      reviews,
      orders,
      orderItems,
      paymentEvents,
      downloadTokens,
      settings,
      analyticsEvents,
      adminAuditLogs,
      blogPosts,
      mediaAssetMeta,
      digitalFileMeta,
    },
  };

  const jsonBytes = Buffer.from(JSON.stringify(payload), "utf8");
  const gzBuffer = gzipSync(jsonBytes, { level: 9 });
  const dataSha256 = sha256(gzBuffer);

  const gzFileName = `neon-full-data-${timestamp}.json.gz`;
  const gzPath = path.join(backupsDir, gzFileName);
  fs.writeFileSync(gzPath, gzBuffer);

  const binarySummary: {
    dir?: string;
    mediaSaved: number;
    mediaEmptySkipped: number;
    mediaTotalBytes: number;
    digitalSaved: number;
    digitalEmptySkipped: number;
    digitalTotalBytes: number;
  } = {
    mediaSaved: 0,
    mediaEmptySkipped: 0,
    mediaTotalBytes: 0,
    digitalSaved: 0,
    digitalEmptySkipped: 0,
    digitalTotalBytes: 0,
  };

  if (withBinaries) {
    const binRoot = path.join(backupsDir, `neon-binaries-${timestamp}`);
    const mediaDir = path.join(binRoot, "media");
    const digitalDir = path.join(binRoot, "digital");
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.mkdirSync(digitalDir, { recursive: true });
    binarySummary.dir = path.relative(process.cwd(), binRoot);

    const mediaIndex: Array<{ id: string; fileName: string; mimeType: string; bytes: number; sha256: string }> = [];
    console.log(`Streaming ${mediaAssetMeta.length} MediaAsset blobs to disk...`);
    for (const meta of mediaAssetMeta) {
      const row = await prisma.mediaAsset.findUnique({
        where: { id: meta.id },
        select: { id: true, data: true },
      });
      if (!row || !row.data || row.data.byteLength === 0) {
        binarySummary.mediaEmptySkipped++;
        continue;
      }
      const buf = Buffer.from(row.data);
      fs.writeFileSync(path.join(mediaDir, meta.id), buf);
      const hash = sha256(buf);
      binarySummary.mediaSaved++;
      binarySummary.mediaTotalBytes += buf.byteLength;
      mediaIndex.push({ id: meta.id, fileName: meta.fileName, mimeType: meta.mimeType, bytes: buf.byteLength, sha256: hash });
    }
    fs.writeFileSync(path.join(mediaDir, "index.json"), JSON.stringify(mediaIndex, null, 2));

    const digitalIndex: Array<{ id: string; fileKey: string; fileName: string; mimeType: string; bytes: number; sha256: string }> = [];
    console.log(`Streaming ${digitalFileMeta.length} DigitalFile blobs to disk...`);
    for (const meta of digitalFileMeta) {
      const row = await prisma.digitalFile.findUnique({
        where: { id: meta.id },
        select: { id: true, data: true },
      });
      if (!row || !row.data || row.data.byteLength === 0) {
        binarySummary.digitalEmptySkipped++;
        continue;
      }
      const buf = Buffer.from(row.data);
      fs.writeFileSync(path.join(digitalDir, meta.id), buf);
      const hash = sha256(buf);
      binarySummary.digitalSaved++;
      binarySummary.digitalTotalBytes += buf.byteLength;
      digitalIndex.push({
        id: meta.id,
        fileKey: meta.fileKey,
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        bytes: buf.byteLength,
        sha256: hash,
      });
    }
    fs.writeFileSync(path.join(digitalDir, "index.json"), JSON.stringify(digitalIndex, null, 2));
  }

  const manifest = {
    version: 2,
    source: "neon-postgresql",
    exportedAt: payload.exportedAt,
    archiveFile: gzFileName,
    archiveBytes: gzBuffer.byteLength,
    uncompressedBytes: jsonBytes.byteLength,
    archiveSha256: dataSha256,
    counts,
    binaries: withBinaries ? binarySummary : "skipped (pass --with-binaries to export raw blobs)",
  };

  const manifestFileName = `neon-full-data-${timestamp}.manifest.json`;
  const manifestPath = path.join(backupsDir, manifestFileName);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  console.log(`\nBackup complete!`);
  console.log(`  Archive:  backups/${gzFileName} (${(gzBuffer.byteLength / 1024).toFixed(1)} KB gzipped, ${(jsonBytes.byteLength / 1024).toFixed(1)} KB raw)`);
  console.log(`  Manifest: backups/${manifestFileName}`);
  console.log(`  SHA-256:  ${dataSha256}`);
  console.log(`  Counts:   ${JSON.stringify(counts)}`);
  if (withBinaries) {
    console.log(
      `  Binaries: ${binarySummary.mediaSaved} media (${(binarySummary.mediaTotalBytes / (1024 * 1024)).toFixed(2)} MB), ${binarySummary.digitalSaved} digital (${(binarySummary.digitalTotalBytes / (1024 * 1024)).toFixed(2)} MB)`,
    );
  }
}

main()
  .catch((err) => {
    console.error("Neon backup failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
