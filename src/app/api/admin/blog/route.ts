import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const blogPostSchema = z.object({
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

export async function GET() {
  try {
    await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const posts = await prisma.blogPost.findMany({
    include: {
      product: {
        select: { id: true, title: true, slug: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json(posts);
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => undefined);
  const parsed = blogPostSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid blog post payload" },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const existing = await prisma.blogPost.findUnique({ where: { slug: data.slug } });
  if (existing) {
    return NextResponse.json({ error: "A blog post with this slug already exists." }, { status: 409 });
  }

  const created = await prisma.blogPost.create({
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
      publishedAt: data.isPublished ? new Date() : null,
    },
    include: {
      product: { select: { id: true, title: true, slug: true } },
    },
  });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "CREATE_BLOG_POST",
    targetType: "BlogPost",
    targetId: created.id,
    details: { slug: created.slug, isPublished: created.isPublished },
    ipAddress: getClientIp(request),
  });

  revalidatePath("/blog");
  revalidatePath(`/blog/${created.slug}`);
  revalidatePath("/sitemap.xml");
  if (created.product?.slug) {
    revalidatePath(`/products/${created.product.slug}`);
  }

  return NextResponse.json(created, { status: 201 });
}
