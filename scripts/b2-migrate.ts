import fs from "node:fs";
import path from "node:path";
import { HeadBucketCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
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

const bucket = process.env.B2_BUCKET || "sew-velvet-files";
const endpoint = process.env.B2_ENDPOINT || "https://s3.us-east-005.backblazeb2.com";
const derivedRegion = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1];
const region = process.env.B2_REGION || derivedRegion || "us-east-005";
const accessKeyId = process.env.B2_KEY_ID || "";
const secretAccessKey = process.env.B2_APPLICATION_KEY || "";
const force = process.argv.includes("--force");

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

async function objectExists(key: string): Promise<boolean> {
  if (force) return false;
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile() && !entry.name.startsWith(".")) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  console.log(`Connecting to Backblaze B2 bucket "${bucket}" (${endpoint})...`);
  await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  console.log("Bucket connection verified.\n");

  // 1. Migrate DigitalFile rows from Postgres -> Backblaze B2
  const dbFiles = await prisma.digitalFile.findMany({
    select: { id: true, fileKey: true, fileName: true, mimeType: true, size: true },
  });
  console.log(`Found ${dbFiles.length} DigitalFile record(s) in Postgres.`);

  let uploadedProducts = 0;
  let skippedProducts = 0;

  for (const meta of dbFiles) {
    const key = meta.fileKey.replace(/^\/+/, "");
    if (await objectExists(key)) {
      console.log(`  [skip] ${key} (already in B2)`);
      skippedProducts++;
      continue;
    }
    const full = await prisma.digitalFile.findUnique({
      where: { id: meta.id },
      select: { data: true },
    });
    if (!full) continue;

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: full.data,
        ContentType: meta.mimeType || "application/octet-stream",
      }),
    );
    console.log(`  [uploaded] ${key} (${(meta.size / 1024).toFixed(1)} KB)`);
    uploadedProducts++;
  }

  // 2. Migrate local storage/products files -> Backblaze B2
  const localRoot = path.resolve(process.cwd(), "storage", "products");
  const localFiles = walkFiles(localRoot);
  if (localFiles.length > 0) {
    console.log(`\nFound ${localFiles.length} local product file(s) in storage/products/.`);
    for (const filePath of localFiles) {
      const relKey = path.relative(localRoot, filePath).split(path.sep).join("/");
      if (await objectExists(relKey)) {
        console.log(`  [skip] ${relKey} (already in B2)`);
        skippedProducts++;
        continue;
      }
      const body = fs.readFileSync(filePath);
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: relKey,
          Body: body,
          ContentType: "application/octet-stream",
        }),
      );
      console.log(`  [uploaded] ${relKey} (${(body.byteLength / 1024).toFixed(1)} KB)`);
      uploadedProducts++;
    }
  }

  // 3. Migrate MediaAsset images from Postgres -> Backblaze B2 media/<id>
  const mediaAssets = await prisma.mediaAsset.findMany({
    select: { id: true, fileName: true, mimeType: true, size: true },
    orderBy: { createdAt: "asc" },
  });
  console.log(`\nFound ${mediaAssets.length} MediaAsset image(s) in Postgres.`);

  let uploadedMedia = 0;
  let skippedMedia = 0;
  const CONCURRENCY = 5;

  for (let i = 0; i < mediaAssets.length; i += CONCURRENCY) {
    const chunk = mediaAssets.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (meta) => {
        const key = `media/${meta.id}`;
        if (await objectExists(key)) {
          skippedMedia++;
          return;
        }
        const full = await prisma.mediaAsset.findUnique({
          where: { id: meta.id },
          select: { data: true },
        });
        if (!full || full.data.byteLength === 0) {
          skippedMedia++;
          return;
        }
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: full.data,
            ContentType: meta.mimeType || "image/webp",
            CacheControl: "public, max-age=31536000, immutable",
          }),
        );
        uploadedMedia++;
      }),
    );
    if ((i + chunk.length) % 25 === 0 || i + chunk.length === mediaAssets.length) {
      console.log(
        `  MediaAsset progress: ${i + chunk.length}/${mediaAssets.length} (${uploadedMedia} uploaded, ${skippedMedia} skipped)`,
      );
    }
  }

  // 4. Upload existing local gzipped backups -> Backblaze B2 backups/
  const backupsDir = path.resolve(process.cwd(), "backups");
  const backupFiles = walkFiles(backupsDir).filter((f) => f.endsWith(".json.gz"));
  let uploadedBackups = 0;
  if (backupFiles.length > 0) {
    console.log(`\nFound ${backupFiles.length} local backup archive(s) in backups/.`);
    for (const filePath of backupFiles) {
      const key = `backups/${path.basename(filePath)}`;
      if (await objectExists(key)) {
        console.log(`  [skip] ${key} (already in B2)`);
        continue;
      }
      const body = fs.readFileSync(filePath);
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: "application/gzip",
        }),
      );
      console.log(`  [uploaded] ${key} (${(body.byteLength / 1024).toFixed(1)} KB)`);
      uploadedBackups++;
    }
  }

  // 5. Switch active Settings.storage provider to Backblaze B2 (credentials stay in env vars)
  const settings = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  if (settings) {
    let existingStorage: Record<string, unknown> = {};
    try {
      existingStorage = JSON.parse(settings.storage);
    } catch {
      existingStorage = {};
    }
    const nextStorage = {
      ...existingStorage,
      provider: "b2",
      bucket,
      endpoint,
      region,
    };
    await prisma.settings.update({
      where: { id: settings.id },
      data: { storage: JSON.stringify(nextStorage) },
    });
    console.log(`\nUpdated Settings (${settings.id}) storage provider -> "b2" (${bucket}).`);
  }

  console.log(
    `\nBackblaze B2 migration complete: ${uploadedProducts} product file(s) uploaded (${skippedProducts} skipped), ${uploadedMedia} image(s) uploaded (${skippedMedia} skipped), ${uploadedBackups} backup(s) uploaded.`,
  );
}

main()
  .catch((err) => {
    console.error("Backblaze B2 migration failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
