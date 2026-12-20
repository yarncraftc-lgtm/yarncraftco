import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PrismaClient } from "@prisma/client";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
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

loadEnvLocal();

const bucket = process.env.B2_BUCKET || "sewvelvet-pins";
const endpoint = process.env.B2_ENDPOINT || "https://s3.us-east-005.backblazeb2.com";
const derivedRegion = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1];
const region = process.env.B2_REGION || derivedRegion || "us-east-005";
const accessKeyId = process.env.B2_KEY_ID || "";
const secretAccessKey = process.env.B2_APPLICATION_KEY || "";

if (!accessKeyId || !secretAccessKey) {
  console.error(
    "Missing B2 credentials. Please set B2_KEY_ID and B2_APPLICATION_KEY in .env.local first.",
  );
  process.exit(1);
}

const s3 = new S3Client({
  region,
  endpoint,
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  credentials: { accessKeyId, secretAccessKey },
});

const prisma = new PrismaClient();

async function main() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const fileName = `yarncraftco-db-backup-${timestamp}.json.gz`;

  console.log("Exporting database snapshot...");
  const [
    users,
    products,
    reviews,
    orders,
    orderItems,
    paymentEvents,
    downloadTokens,
    settings,
    blogPosts,
    adminAuditLogs,
    mediaAssetMeta,
    digitalFileMeta,
  ] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true, updatedAt: true },
    }),
    prisma.product.findMany(),
    prisma.review.findMany(),
    prisma.order.findMany(),
    prisma.orderItem.findMany(),
    prisma.paymentEvent.findMany(),
    prisma.downloadToken.findMany(),
    prisma.settings.findMany(),
    prisma.blogPost.findMany(),
    prisma.adminAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000 }),
    prisma.mediaAsset.findMany({
      select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true },
    }),
    prisma.digitalFile.findMany({
      select: { id: true, fileKey: true, fileName: true, mimeType: true, size: true, createdAt: true },
    }),
  ]);

  const snapshot = {
    version: 1,
    brand: "YarnCraftCo",
    exportedAt: new Date().toISOString(),
    counts: {
      users: users.length,
      products: products.length,
      reviews: reviews.length,
      orders: orders.length,
      orderItems: orderItems.length,
      paymentEvents: paymentEvents.length,
      downloadTokens: downloadTokens.length,
      settings: settings.length,
      blogPosts: blogPosts.length,
      adminAuditLogs: adminAuditLogs.length,
      mediaAssets: mediaAssetMeta.length,
      digitalFiles: digitalFileMeta.length,
    },
    data: {
      users,
      products,
      reviews,
      orders,
      orderItems,
      paymentEvents,
      downloadTokens,
      settings,
      blogPosts,
      adminAuditLogs,
      mediaAssetMeta,
      digitalFileMeta,
    },
  };

  const gzBuffer = gzipSync(Buffer.from(JSON.stringify(snapshot), "utf8"), { level: 9 });

  const backupsDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(backupsDir, { recursive: true });
  const localPath = path.join(backupsDir, fileName);
  fs.writeFileSync(localPath, gzBuffer);
  console.log(`Saved local backup: backups/${fileName} (${(gzBuffer.byteLength / 1024).toFixed(1)} KB)`);

  const b2Key = `backups/${fileName}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: b2Key,
      Body: gzBuffer,
      ContentType: "application/gzip",
    }),
  );

  console.log(`Uploaded backup to Backblaze B2: s3://${bucket}/${b2Key}`);
}

main()
  .catch((err) => {
    console.error("Backblaze B2 backup failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
