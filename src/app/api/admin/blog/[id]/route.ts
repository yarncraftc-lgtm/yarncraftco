import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

import { assertNoQueryInjection } from "@/lib/db/security";
import { revalidateBlogCategoryPaths } from "@/lib/blog-categories";

const updateBlogSchema = z.object({
  title: z.string().trim().min(2).max(180),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
  excerpt: z.string().trim().max(400).optional().default(""),
  content: z.string().trim().min(10),
  coverImage: z.string().trim().nullable().optional(),
  productId: z.string().trim().nullable().optional(),
  categoryId: z.string().trim().nullable().optional(),
  subCategoryId: z.string().trim().nullable().optional(),
  seoTitle: z.string().trim().max(120).nullable().optional(),
  seoDescription: z.string().trim().max(260).nullable().optional(),
  isPublished: z.boolean().default(false),
});

async function resolveValidCategoryPair(
  categoryId?: string | null,
  subCategoryId?: string | null,
): Promise<{ categoryId: string | null; subCategoryId: string | null }> {
  const catId = categoryId || null;
  const subId = subCategoryId || null;
  if (!catId && !subId) return { categoryId: null, subCategoryId: null };

  if (subId) {
    const sub = await prisma.blogCategory.findUnique({
      where: { id: subId },
      select: { id: true, parentId: true },
    });
    if (sub && sub.parentId) {
      return { categoryId: sub.parentId, subCategoryId: sub.id };
    }
    return { categoryId: catId, subCategoryId: null };
  }

  if (catId) {
    const cat = await prisma.blogCategory.findUnique({
      where: { id: catId },
      select: { id: true, parentId: true },
    });
    if (!cat) return { categoryId: null, subCategoryId: null };
    if (cat.parentId) return { categoryId: cat.parentId, subCategoryId: cat.id };
    return { categoryId: cat.id, subCategoryId: null };
  }

  return { categoryId: null, subCategoryId: null };
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.blogPost.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Blog post not found" }, { status: 404 });
  }

  let json: unknown;
  try {
    json = await request.json();
    assertNoQueryInjection(json);
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
  const parsed = updateBlogSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid blog post payload" },
      { status: 400 },
    );
  }

  const data = parsed.data;
  if (data.slug !== existing.slug) {
    const conflict = await prisma.blogPost.findUnique({ where: { slug: data.slug } });
    if (conflict) {
      return NextResponse.json({ error: "Slug already in use." }, { status: 409 });
    }
  }

  const catPair = await resolveValidCategoryPair(data.categoryId, data.subCategoryId);

  const updated = await prisma.blogPost.update({
    where: { id },
    data: {
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt || "",
      content: data.content,
      coverImage: data.coverImage || null,
      productId: data.productId || null,
      categoryId: catPair.categoryId,
      subCategoryId: catPair.subCategoryId,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
      isPublished: data.isPublished,
      publishedAt: data.isPublished ? existing.publishedAt ?? new Date() : null,
    },
    include: {
      product: { select: { id: true, title: true, slug: true } },
      category: { select: { id: true, name: true, slug: true } },
      subCategory: { select: { id: true, name: true, slug: true } },
    },
  });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "UPDATE_BLOG_POST",
    targetType: "BlogPost",
    targetId: updated.id,
    details: { slug: updated.slug, isPublished: updated.isPublished },
    ipAddress: getClientIp(request),
  });

  revalidateBlogCategoryPaths();
  revalidatePath(`/blog/${existing.slug}`);
  revalidatePath(`/blog/${updated.slug}`);
  if (updated.product?.slug) {
    revalidatePath(`/products/${updated.product.slug}`);
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.blogPost.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Blog post not found" }, { status: 404 });
  }

  await prisma.blogPost.delete({ where: { id } });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "DELETE_BLOG_POST",
    targetType: "BlogPost",
    targetId: id,
    details: { slug: existing.slug },
    ipAddress: getClientIp(request),
  });

  revalidateBlogCategoryPaths();
  revalidatePath(`/blog/${existing.slug}`);

  return NextResponse.json({ deleted: true });
}
