import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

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
  seoTitle: z.string().trim().max(120).nullable().optional(),
  seoDescription: z.string().trim().max(260).nullable().optional(),
  isPublished: z.boolean().default(false),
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
  const existing = await prisma.blogPost.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Blog post not found" }, { status: 404 });
  }

  const json = await request.json().catch(() => undefined);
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

  const updated = await prisma.blogPost.update({
    where: { id },
    data: {
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt || "",
      content: data.content,
      coverImage: data.coverImage || null,
      productId: data.productId || null,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
      isPublished: data.isPublished,
      publishedAt: data.isPublished ? existing.publishedAt ?? new Date() : null,
    },
    include: {
      product: { select: { id: true, title: true, slug: true } },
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

  revalidatePath("/blog");
  revalidatePath(`/blog/${existing.slug}`);
  revalidatePath(`/blog/${updated.slug}`);
  revalidatePath("/sitemap.xml");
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

  revalidatePath("/blog");
  revalidatePath(`/blog/${existing.slug}`);
  revalidatePath("/sitemap.xml");

  return NextResponse.json({ deleted: true });
}
