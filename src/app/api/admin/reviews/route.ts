import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

const adminReviewSchema = z.object({
  productId: z.string().min(1, "Please select a product"),
  authorName: z.string().trim().min(2, "Author name is required").max(80),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5, "Comment must be at least 5 characters").max(1200),
  isVerified: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reviews = await prisma.review.findMany({
    include: {
      product: { select: { id: true, title: true, slug: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json(reviews);
}

export async function POST(request: Request) {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => undefined);
  const parsed = adminReviewSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review payload" },
      { status: 400 },
    );
  }

  const product = await prisma.product.findUnique({
    where: { id: parsed.data.productId },
    select: { id: true, slug: true, title: true, deletedAt: true },
  });

  if (!product || product.deletedAt) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const created = await prisma.review.create({
    data: {
      productId: product.id,
      userId: session.user?.id ?? null,
      authorName: parsed.data.authorName,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      isVerified: parsed.data.isVerified,
      isApproved: true,
    },
    include: {
      product: { select: { id: true, title: true, slug: true } },
    },
  });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "CREATE_REVIEW_ADMIN",
    targetType: "Review",
    targetId: created.id,
    details: { productId: product.id, rating: created.rating, authorName: created.authorName },
    ipAddress: getClientIp(request),
  });

  revalidatePath("/");
  revalidatePath(`/products/${product.slug}`);

  return NextResponse.json(created, { status: 201 });
}
