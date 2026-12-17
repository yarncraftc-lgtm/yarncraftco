import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { deserializeSettings } from "@/lib/serializers";
import { storeUploadedProductFile } from "@/lib/storage";
import { optimizePdfBuffer } from "@/lib/pdf-optimize";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Please select a file to upload." }, { status: 400 });
  }

  const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File must be non-empty and under 100 MB." },
      { status: 413 },
    );
  }

  const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const storage = (settings?.storage ?? {}) as Record<string, unknown>;

  try {
    const arrayBuffer = await file.arrayBuffer();
    let fileBuffer: Buffer = Buffer.from(arrayBuffer);
    let pdfOptimization: {
      originalBytes: number;
      optimizedBytes: number;
      savedPercent: number;
      imagesOptimized: number;
    } | null = null;

    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (isPdf) {
      const opt = await optimizePdfBuffer(fileBuffer);
      if (opt.applied) {
        fileBuffer = opt.buffer;
        pdfOptimization = {
          originalBytes: opt.originalBytes,
          optimizedBytes: opt.optimizedBytes,
          savedPercent: opt.savedPercent,
          imagesOptimized: opt.imagesOptimized,
        };
      }
    }

    const result = await storeUploadedProductFile({
      fileBuffer,
      originalName: file.name,
      contentType: file.type,
      storage,
    });

    await recordAdminAudit({
      userId: session.user?.id,
      action: "UPLOAD_PRODUCT_FILE",
      targetType: "ProductFile",
      targetId: result.fileKey,
      details: {
        fileName: result.fileName,
        fileSize: result.fileSize,
        provider: result.provider,
        ...(pdfOptimization ? { pdfOptimization } : {}),
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      {
        ...result,
        ...(pdfOptimization ? { pdfOptimization } : {}),
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to upload file." },
      { status: 400 },
    );
  }
}
