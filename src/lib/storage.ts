import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

export interface StorageConfig extends Record<string, unknown> {
  provider?: string;
  baseUrl?: string;
  bucket?: string;
  accessKey?: string;
  secretKey?: string;
  accountId?: string;
  endpoint?: string;
  region?: string;
}

const cachedClients = new Map<string, S3Client>();
const MAX_S3_CLIENTS = 8;

const ALLOWED_PRODUCT_EXTENSIONS = new Set([
  ".zip",
  ".rar",
  ".7z",
  ".pdf",
  ".epub",
  ".fig",
  ".sketch",
  ".psd",
  ".ai",
  ".eps",
  ".dxf",
  ".stl",
  ".obj",
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".mp4",
  ".mp3",
  ".wav",
  ".json",
  ".csv",
  ".xlsx",
  ".xls",
  ".docx",
  ".doc",
  ".pptx",
  ".ppt",
  ".rtf",
  ".md",
  ".txt",
  ".ttf",
  ".otf",
  ".woff",
  ".woff2",
]);

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

export function getLocalStorageDir(): string {
  return path.resolve(process.env.LOCAL_STORAGE_DIR ?? path.join(process.cwd(), "storage", "products"));
}

export function resolveSafeLocalPath(fileKey: string): string {
  const baseDir = getLocalStorageDir();
  const normalizedKey = fileKey.replace(/^\/+/, "");
  const resolved = path.resolve(baseDir, normalizedKey);
  if (resolved !== baseDir && !resolved.startsWith(`${baseDir}${path.sep}`)) {
    throw new Error("Invalid file key path");
  }
  return resolved;
}

function resolveS3Settings(storage: StorageConfig) {
  const provider = (storage.provider as string | undefined) ?? process.env.STORAGE_PROVIDER ?? "local";

  if (provider === "r2") {
    const accountId = (storage.accountId as string | undefined) || process.env.R2_ACCOUNT_ID || "";
    const bucket = (storage.bucket as string | undefined) || process.env.R2_BUCKET || process.env.STORAGE_BUCKET || "";
    const accessKey =
      (storage.accessKey as string | undefined) ||
      process.env.R2_ACCESS_KEY_ID ||
      process.env.STORAGE_ACCESS_KEY ||
      "";
    const secretKey =
      (storage.secretKey as string | undefined) ||
      process.env.R2_SECRET_ACCESS_KEY ||
      process.env.STORAGE_SECRET_KEY ||
      "";
    const endpoint = accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "";

    return { provider, bucket, accessKey, secretKey, endpoint, region: "auto" };
  }

  if (provider === "b2") {
    const bucket = (storage.bucket as string | undefined) || process.env.B2_BUCKET || process.env.STORAGE_BUCKET || "";
    const accessKey =
      (storage.accessKey as string | undefined) ||
      process.env.B2_KEY_ID ||
      process.env.STORAGE_ACCESS_KEY ||
      "";
    const secretKey =
      (storage.secretKey as string | undefined) ||
      process.env.B2_APPLICATION_KEY ||
      process.env.STORAGE_SECRET_KEY ||
      "";
    const endpoint =
      (storage.endpoint as string | undefined) ||
      process.env.B2_ENDPOINT ||
      "https://s3.us-east-005.backblazeb2.com";
    const derivedRegion = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1];
    const region =
      (storage.region as string | undefined) ||
      process.env.B2_REGION ||
      derivedRegion ||
      "us-east-005";

    return { provider, bucket, accessKey, secretKey, endpoint, region };
  }

  if (provider === "s3") {
    const bucket = (storage.bucket as string | undefined) || process.env.S3_BUCKET || process.env.STORAGE_BUCKET || "";
    const accessKey =
      (storage.accessKey as string | undefined) ||
      process.env.S3_ACCESS_KEY_ID ||
      process.env.STORAGE_ACCESS_KEY ||
      "";
    const secretKey =
      (storage.secretKey as string | undefined) ||
      process.env.S3_SECRET_ACCESS_KEY ||
      process.env.STORAGE_SECRET_KEY ||
      "";
    const endpoint = (storage.endpoint as string | undefined) || process.env.S3_ENDPOINT || "";
    const region = (storage.region as string | undefined) || process.env.S3_REGION || "auto";

    return { provider, bucket, accessKey, secretKey, endpoint, region };
  }

  return { provider, bucket: "", accessKey: "", secretKey: "", endpoint: "", region: "auto" };
}

function getS3Client({
  endpoint,
  region,
  accessKey,
  secretKey,
}: {
  endpoint?: string;
  region: string;
  accessKey: string;
  secretKey: string;
}) {
  const secretHash = createHash("sha256").update(secretKey).digest("hex").slice(0, 12);
  const cacheKey = `${endpoint ?? "aws"}:${region}:${accessKey}:${secretHash}`;
  let client = cachedClients.get(cacheKey);
  if (!client) {
    if (cachedClients.size >= MAX_S3_CLIENTS) {
      const oldestKey = cachedClients.keys().next().value;
      if (oldestKey) {
        cachedClients.get(oldestKey)?.destroy();
        cachedClients.delete(oldestKey);
      }
    }
    client = new S3Client({
      region,
      ...(endpoint ? { endpoint } : {}),
      // Prevent AWS SDK v3.729+ default CRC32 checksum headers that break B2/R2 presigned URLs
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
      },
    });
    cachedClients.set(cacheKey, client);
  }
  return client;
}

export type ResolvedDownload =
  | { kind: "redirect"; url: string }
  | { kind: "database"; data: Uint8Array; fileName: string; mimeType: string; size: number }
  | { kind: "local"; filePath: string; fileName: string; size: number };

export async function resolveDownloadTarget(
  fileKey: string,
  storage: StorageConfig,
  preferredFileName?: string | null,
): Promise<ResolvedDownload> {
  const settings = resolveS3Settings(storage);

  if (
    (settings.provider === "b2" || settings.provider === "r2" || settings.provider === "s3") &&
    settings.bucket &&
    settings.accessKey &&
    settings.secretKey
  ) {
    const client = getS3Client({
      endpoint: settings.endpoint || undefined,
      region: settings.region,
      accessKey: settings.accessKey,
      secretKey: settings.secretKey,
    });
    const safeName = path.basename(preferredFileName || fileKey);
    const command = new GetObjectCommand({
      Bucket: settings.bucket,
      Key: fileKey.replace(/^\/+/, ""),
      ResponseContentDisposition: `attachment; filename="${safeName.replace(/"/g, "")}"`,
    });

    const url = await getSignedUrl(client, command, { expiresIn: 60 * 5 });
    return { kind: "redirect", url };
  }

  // Primary serverless-safe private storage: Neon Postgres DigitalFile table
  const normalizedKey = fileKey.replace(/^\/+/, "");
  const dbFile = await prisma.digitalFile.findUnique({
    where: { fileKey: normalizedKey },
  });

  if (dbFile) {
    return {
      kind: "database",
      data: dbFile.data,
      fileName: path.basename(preferredFileName || dbFile.fileName || normalizedKey),
      mimeType: dbFile.mimeType || "application/octet-stream",
      size: dbFile.size,
    };
  }

  // Fallback to local filesystem (local development)
  const filePath = resolveSafeLocalPath(fileKey);
  const info = await stat(filePath);
  if (!info.isFile()) {
    throw new Error("Digital asset file not found");
  }

  return {
    kind: "local",
    filePath,
    fileName: path.basename(preferredFileName || fileKey),
    size: info.size,
  };
}

export async function readLocalAsset(filePath: string): Promise<Buffer> {
  return readFile(filePath);
}

export function openLocalAssetStream(filePath: string): ReadableStream<Uint8Array> {
  return Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>;
}

export function sanitizeUploadFilename(originalName: string): {
  fileName: string;
  extension: string;
} {
  const base = path.basename(originalName).trim();
  const ext = path.extname(base).toLowerCase();
  if (!ext || !ALLOWED_PRODUCT_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file type (${ext || "no extension"}). Please upload a standard archive, PDF, document, or digital asset.`,
    );
  }

  const stem = base
    .slice(0, -ext.length)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

  return {
    fileName: `${stem || "asset"}${ext}`,
    extension: ext,
  };
}

export async function storeUploadedProductFile({
  fileBuffer,
  originalName,
  contentType,
  storage,
}: {
  fileBuffer: Buffer;
  originalName: string;
  contentType: string;
  storage: StorageConfig;
}): Promise<{
  fileKey: string;
  fileName: string;
  fileSize: number;
  fileMime: string;
  provider: string;
}> {
  if (fileBuffer.byteLength === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (fileBuffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("File size exceeds the 100 MB limit.");
  }

  const { fileName } = sanitizeUploadFilename(originalName);
  const uniquePrefix = randomBytes(8).toString("hex");
  const fileKey = `products/${uniquePrefix}-${fileName}`;
  const mime = contentType || "application/octet-stream";
  const settings = resolveS3Settings(storage);

  if (
    (settings.provider === "b2" || settings.provider === "r2" || settings.provider === "s3") &&
    settings.bucket &&
    settings.accessKey &&
    settings.secretKey
  ) {
    const client = getS3Client({
      endpoint: settings.endpoint || undefined,
      region: settings.region,
      accessKey: settings.accessKey,
      secretKey: settings.secretKey,
    });

    await client.send(
      new PutObjectCommand({
        Bucket: settings.bucket,
        Key: fileKey,
        Body: fileBuffer,
        ContentType: mime,
      }),
    );

    return {
      fileKey,
      fileName,
      fileSize: fileBuffer.byteLength,
      fileMime: mime,
      provider: settings.provider,
    };
  }

  // Persist privately in Neon Postgres (works reliably on Vercel serverless & local dev)
  await prisma.digitalFile.upsert({
    where: { fileKey },
    update: {
      fileName,
      mimeType: mime,
      size: fileBuffer.byteLength,
      data: fileBuffer,
    },
    create: {
      fileKey,
      fileName,
      mimeType: mime,
      size: fileBuffer.byteLength,
      data: fileBuffer,
    },
  });

  return {
    fileKey,
    fileName,
    fileSize: fileBuffer.byteLength,
    fileMime: mime,
    provider: "database",
  };
}

export function isB2EnvConfigured(): boolean {
  return Boolean(
    (process.env.STORAGE_PROVIDER === "b2" || process.env.B2_BUCKET) &&
      process.env.B2_BUCKET &&
      process.env.B2_KEY_ID &&
      process.env.B2_APPLICATION_KEY,
  );
}

function getEnvB2Config() {
  const bucket = process.env.B2_BUCKET || "";
  const accessKey = process.env.B2_KEY_ID || "";
  const secretKey = process.env.B2_APPLICATION_KEY || "";
  const endpoint = process.env.B2_ENDPOINT || "https://s3.us-east-005.backblazeb2.com";
  const derivedRegion = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i)?.[1];
  const region = process.env.B2_REGION || derivedRegion || "us-east-005";
  return { bucket, accessKey, secretKey, endpoint, region };
}

export async function uploadMediaObjectToB2(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<boolean> {
  if (!isB2EnvConfigured()) return false;
  const cfg = getEnvB2Config();
  const client = getS3Client(cfg);
  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key.replace(/^\/+/, ""),
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return true;
}

export async function fetchMediaObjectFromB2(key: string): Promise<Buffer | null> {
  if (!isB2EnvConfigured()) return null;
  const cfg = getEnvB2Config();
  const client = getS3Client(cfg);
  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: cfg.bucket,
        Key: key.replace(/^\/+/, ""),
      }),
    );
    if (!res.Body) return null;
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  } catch {
    return null;
  }
}
