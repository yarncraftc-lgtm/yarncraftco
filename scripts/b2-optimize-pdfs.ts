import fs from "node:fs";
import path from "node:path";
import {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { PrismaClient } from "@prisma/client";
import { optimizePdfBuffer } from "../src/lib/pdf-optimize";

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

if (!accessKeyId || !secretAccessKey) {
  console.error("Missing B2_KEY_ID or B2_APPLICATION_KEY in .env.local.");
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

async function listAllProductPdfs(): Promise<Array<{ key: string; size: number }>> {
  const items: Array<{ key: string; size: number }> = [];
  let continuationToken: string | undefined;
  do {
    const res = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: "products/",
        ContinuationToken: continuationToken,
      }),
    );
    for (const obj of res.Contents ?? []) {
      if (obj.Key && obj.Key.toLowerCase().endsWith(".pdf")) {
        items.push({ key: obj.Key, size: obj.Size ?? 0 });
      }
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);
  return items;
}

async function main() {
  const pdfs = await listAllProductPdfs();
  console.log(`Found ${pdfs.length} PDF(s) in Backblaze B2 (${bucket}/products/).\n`);

  let totalOriginal = 0;
  let totalFinal = 0;
  let optimizedCount = 0;
  let skippedCount = 0;

  for (const item of pdfs) {
    if (item.size < 20_000) {
      skippedCount++;
      totalOriginal += item.size;
      totalFinal += item.size;
      continue;
    }

    const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: item.key }));
    if (!res.Body) continue;
    const originalBuffer = Buffer.from(await res.Body.transformToByteArray());
    totalOriginal += originalBuffer.byteLength;

    const result = await optimizePdfBuffer(originalBuffer, {
      maxImageDimension: 1400,
      jpegQuality: 78,
      flatePhotoQuality: 80,
    });

    if (!result.applied || result.savedPercent < 5) {
      totalFinal += originalBuffer.byteLength;
      skippedCount++;
      console.log(
        `  [keep] ${item.key} (${(originalBuffer.byteLength / 1024).toFixed(0)} KB — ${result.skippedReason ?? "minimal savings"})`,
      );
      continue;
    }

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: item.key,
        Body: result.buffer,
        ContentType: "application/pdf",
      }),
    );

    // Sync updated fileSize in Postgres Product & DigitalFile metadata
    await Promise.all([
      prisma.product.updateMany({
        where: { fileKey: item.key },
        data: { fileSize: result.optimizedBytes },
      }),
      prisma.digitalFile
        .updateMany({
          where: { fileKey: item.key },
          data: { size: result.optimizedBytes },
        })
        .catch(() => undefined),
    ]);

    totalFinal += result.optimizedBytes;
    optimizedCount++;
    console.log(
      `  [compressed] ${item.key}: ${(result.originalBytes / 1024).toFixed(0)} KB -> ${(result.optimizedBytes / 1024).toFixed(0)} KB (-${result.savedPercent}%, ${result.imagesOptimized} img)`,
    );
  }

  const totalSaved = totalOriginal - totalFinal;
  const totalPct = totalOriginal > 0 ? ((totalSaved / totalOriginal) * 100).toFixed(1) : "0.0";
  console.log(`\n========================================`);
  console.log(`PDF Optimization Complete (${optimizedCount} compressed, ${skippedCount} kept):`);
  console.log(
    `  Before: ${(totalOriginal / (1024 * 1024)).toFixed(2)} MB -> After: ${(totalFinal / (1024 * 1024)).toFixed(2)} MB (Saved ${(totalSaved / (1024 * 1024)).toFixed(2)} MB / -${totalPct}%)`,
  );
  console.log(`========================================`);
}

main()
  .catch((err) => {
    console.error("PDF optimization failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
