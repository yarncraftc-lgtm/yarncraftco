import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import { assertNoQueryInjection, safeIdSchema, safeSlugSchema } from "@/lib/db/security";
import { revalidateBlogCategoryPaths } from "@/lib/blog-categories";

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: safeSlugSchema,
  description: z.string().trim().max(320).optional().default(""),
  parentId: safeIdSchema.nullable().optional(),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export async function GET() {
  try {
    await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [categories, posts] = await Promise.all([
    prisma.blogCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.blogPost.findMany({
      select: { categoryId: true, subCategoryId: true },
    }),
  ]);

  const counts = new Map<string, number>();
  for (const post of posts) {
    if (post.categoryId) counts.set(post.categoryId, (counts.get(post.categoryId) ?? 0) + 1);
    if (post.subCategoryId) counts.set(post.subCategoryId, (counts.get(post.subCategoryId) ?? 0) + 1);
  }

  return NextResponse.json(
    categories.map((c) => ({
      ...c,
      postCount: counts.get(c.id) ?? 0,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  );
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
    assertNoQueryInjection(json);
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = createCategorySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid category data" },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const existing = await prisma.blogCategory.findUnique({ where: { slug: data.slug } });
  if (existing) {
    return NextResponse.json({ error: "A category with this slug already exists." }, { status: 409 });
  }

  // Application-layer depth rule: max 2 levels (Category -> Sub-Category)
  let parentId: string | null = null;
  if (data.parentId) {
    const parent = await prisma.blogCategory.findUnique({
      where: { id: data.parentId },
      select: { id: true, parentId: true },
    });
    if (!parent) {
      return NextResponse.json({ error: "Parent category not found." }, { status: 400 });
    }
    if (parent.parentId) {
      return NextResponse.json(
        { error: "Sub-categories can only be placed under a top-level category." },
        { status: 400 },
      );
    }
    parentId = parent.id;
  }

  const created = await prisma.blogCategory.create({
    data: {
      name: data.name,
      slug: data.slug,
      description: data.description,
      parentId,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
    },
  });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "CREATE_BLOG_CATEGORY",
    targetType: "BlogCategory",
    targetId: created.id,
    details: { slug: created.slug, parentId: created.parentId },
    ipAddress: getClientIp(request),
  });

  revalidateBlogCategoryPaths();

  return NextResponse.json(
    {
      ...created,
      postCount: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    },
    { status: 201 },
  );
}
