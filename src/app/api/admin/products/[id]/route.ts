import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { deserializeProduct } from "@/lib/serializers";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const updateSchema = z
  .object({
    title: z.string().min(1).optional(),
    slug: z.string().min(3).optional(),
    shortDescription: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    priceIDR: z.number().int().positive().optional(),
    salePriceIDR: z.number().int().positive().nullable().optional(),
    images: z.array(z.string().min(1)).min(1).optional(),
    fileKey: z.string().min(1).optional(),
    fileName: z.string().nullable().optional(),
    fileSize: z.number().int().nonnegative().nullable().optional(),
    fileMime: z.string().nullable().optional(),
    seoTitle: z.string().max(160).nullable().optional(),
    seoDescription: z.string().max(320).nullable().optional(),
    isActive: z.boolean().optional(),
    tags: z.array(z.string()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const json = await request.json().catch(() => undefined);
  const parsed = updateSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  }

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || product.deletedAt) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  if (parsed.data.slug && parsed.data.slug !== product.slug) {
    const slugExists = await prisma.product.findUnique({ where: { slug: parsed.data.slug } });
    if (slugExists) {
      return NextResponse.json({ error: "Slug already exists" }, { status: 409 });
    }
  }

  const updateData: Record<string, unknown> = {};

  if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
  if (parsed.data.slug !== undefined) updateData.slug = parsed.data.slug;
  if (parsed.data.shortDescription !== undefined)
    updateData.shortDescription = parsed.data.shortDescription;
  if (parsed.data.description !== undefined) updateData.description = parsed.data.description;
  if (parsed.data.priceIDR !== undefined) updateData.priceIDR = parsed.data.priceIDR;
  if (parsed.data.salePriceIDR !== undefined)
    updateData.salePriceIDR = parsed.data.salePriceIDR ?? null;
  if (parsed.data.fileKey !== undefined) updateData.fileKey = parsed.data.fileKey;
  if (parsed.data.fileName !== undefined) updateData.fileName = parsed.data.fileName;
  if (parsed.data.fileSize !== undefined) updateData.fileSize = parsed.data.fileSize;
  if (parsed.data.fileMime !== undefined) updateData.fileMime = parsed.data.fileMime;
  if (parsed.data.seoTitle !== undefined) updateData.seoTitle = parsed.data.seoTitle;
  if (parsed.data.seoDescription !== undefined)
    updateData.seoDescription = parsed.data.seoDescription;
  if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;
  if (parsed.data.images) updateData.images = JSON.stringify(parsed.data.images);
  if (parsed.data.tags) updateData.tags = JSON.stringify(parsed.data.tags);

  const updated = await prisma.product.update({
    where: { id },
    data: updateData,
  });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "UPDATE_PRODUCT",
    targetType: "Product",
    targetId: updated.id,
    details: { slug: updated.slug },
    ipAddress: getClientIp(request),
  });

  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  revalidatePath(`/products/${product.slug}`);
  revalidatePath(`/products/${updated.slug}`);

  return NextResponse.json(deserializeProduct(updated));
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || product.deletedAt) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  // Soft-delete so historical OrderItems and customer DownloadTokens remain intact
  await prisma.product.update({
    where: { id },
    data: {
      isActive: false,
      deletedAt: new Date(),
    },
  });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "DELETE_PRODUCT",
    targetType: "Product",
    targetId: id,
    details: { slug: product.slug },
    ipAddress: getClientIp(request),
  });

  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  revalidatePath(`/products/${product.slug}`);

  return NextResponse.json({ success: true });
}
