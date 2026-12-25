import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import { assertNoQueryInjection, safeIdSchema, safeSlugSchema } from "@/lib/db/security";
import { revalidateBlogCategoryPaths } from "@/lib/blog-categories";

const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: safeSlugSchema,
  description: z.string().trim().max(320).optional().default(""),
  parentId: safeIdSchema.nullable().optional(),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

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
  if (!safeIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid category id" }, { status: 400 });
  }

  const existing = await prisma.blogCategory.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }

  let json: unknown;
  try {
    json = await request.json();
    assertNoQueryInjection(json);
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = updateCategorySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid category data" },
      { status: 400 },
    );
  }

  const data = parsed.data;
  if (data.slug !== existing.slug) {
    const conflict = await prisma.blogCategory.findUnique({ where: { slug: data.slug } });
    if (conflict) {
      return NextResponse.json({ error: "Slug already in use." }, { status: 409 });
    }
  }

  let nextParentId: string | null = null;
  if (data.parentId) {
    if (data.parentId === id) {
      return NextResponse.json({ error: "Category cannot be its own parent." }, { status: 400 });
    }
    const childCount = await prisma.blogCategory.count({ where: { parentId: id } });
    if (childCount > 0) {
      return NextResponse.json(
        { error: "Cannot move a top-level category under another category while it has sub-categories." },
        { status: 400 },
      );
    }
    const parent = await prisma.blogCategory.findUnique({
      where: { id: data.parentId },
      select: { id: true, parentId: true },
    });
    if (!parent || parent.parentId) {
      return NextResponse.json(
        { error: "Parent must be an existing top-level category." },
        { status: 400 },
      );
    }
    nextParentId = parent.id;
  }

  const updated = await prisma.blogCategory.update({
    where: { id },
    data: {
      name: data.name,
      slug: data.slug,
      description: data.description,
      parentId: nextParentId,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
    },
  });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "UPDATE_BLOG_CATEGORY",
    targetType: "BlogCategory",
    targetId: updated.id,
    details: { slug: updated.slug, parentId: updated.parentId, isActive: updated.isActive },
    ipAddress: getClientIp(request),
  });

  revalidateBlogCategoryPaths();

  return NextResponse.json({
    ...updated,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  });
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
  if (!safeIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid category id" }, { status: 400 });
  }

  const existing = await prisma.blogCategory.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }

  const childCount = await prisma.blogCategory.count({ where: { parentId: id } });
  if (childCount > 0) {
    return NextResponse.json(
      { error: "Delete or move all sub-categories first before deleting this category." },
      { status: 409 },
    );
  }

  // Application-layer cleanup so MongoDB never leaves dangling category references on posts
  await Promise.all([
    prisma.blogPost.updateMany({ where: { categoryId: id }, data: { categoryId: null, subCategoryId: null } }),
    prisma.blogPost.updateMany({ where: { subCategoryId: id }, data: { subCategoryId: null } }),
  ]);

  await prisma.blogCategory.delete({ where: { id } });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "DELETE_BLOG_CATEGORY",
    targetType: "BlogCategory",
    targetId: id,
    details: { slug: existing.slug },
    ipAddress: getClientIp(request),
  });

  revalidateBlogCategoryPaths();

  return NextResponse.json({ deleted: true });
}
