import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerAuthSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5, "Review must be at least 5 characters").max(1000),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const product = await prisma.product.findUnique({
    where: { slug },
    select: { id: true, isActive: true, deletedAt: true },
  });

  if (!product || !product.isActive || product.deletedAt) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const checkEligibility = request.nextUrl.searchParams.get("eligibility") === "1";
  if (checkEligibility) {
    const privateHeaders = { "Cache-Control": "private, no-store" };
    const session = await getServerAuthSession();
    if (!session?.user?.id || !session.user.email) {
      return NextResponse.json(
        { isSignedIn: false, canReview: false, hasReviewed: false },
        { headers: privateHeaders },
      );
    }
    const isAdminOrStaff = session.user.role === "ADMIN" || session.user.role === "STAFF";
    if (isAdminOrStaff) {
      return NextResponse.json(
        { isSignedIn: true, canReview: true, hasReviewed: false },
        { headers: privateHeaders },
      );
    }
    const normalizedEmail = session.user.email.toLowerCase();
    const [paidOrder, existingReview] = await Promise.all([
      prisma.order.findFirst({
        where: {
          status: "paid",
          OR: [
            { userId: session.user.id },
            { customerEmail: normalizedEmail },
          ],
          orderItems: { some: { productId: product.id } },
        },
        select: { id: true },
      }),
      prisma.review.findFirst({
        where: { productId: product.id, userId: session.user.id },
        select: { id: true },
      }),
    ]);
    return NextResponse.json(
      {
        isSignedIn: true,
        canReview: Boolean(paidOrder),
        hasReviewed: Boolean(existingReview),
      },
      { headers: privateHeaders },
    );
  }

  const offsetParam = Number(request.nextUrl.searchParams.get("offset") ?? "0");
  const skip = Number.isFinite(offsetParam) ? Math.max(Math.trunc(offsetParam), 0) : 0;

  const reviews = await prisma.review.findMany({
    where: { productId: product.id, isApproved: true },
    orderBy: { createdAt: "desc" },
    take: 50,
    skip,
    select: {
      id: true,
      authorName: true,
      rating: true,
      comment: true,
      isVerified: true,
      createdAt: true,
    },
  });

  return NextResponse.json(reviews, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const session = await getServerAuthSession();
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json(
      { error: "Please sign in to write a review." },
      { status: 401 },
    );
  }

  const ip = getClientIp(request);
  const limit = checkRateLimit(`review:${ip}`, { limit: 10, windowMs: 10 * 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many reviews submitted. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const { slug } = await context.params;
  const product = await prisma.product.findUnique({
    where: { slug },
    select: { id: true, slug: true, isActive: true, deletedAt: true },
  });

  if (!product || !product.isActive || product.deletedAt) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const json = await request.json().catch(() => undefined);
  const parsed = createReviewSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review data" },
      { status: 400 },
    );
  }

  const isAdminOrStaff = session.user.role === "ADMIN" || session.user.role === "STAFF";

  if (!isAdminOrStaff) {
    const normalizedEmail = session.user.email.toLowerCase();
    // Verify the signed-in customer has a completed paid purchase and hasn't reviewed yet in parallel
    const [verifiedOrder, existingReview] = await Promise.all([
      prisma.order.findFirst({
        where: {
          status: "paid",
          OR: [
            { userId: session.user.id },
            { customerEmail: normalizedEmail },
          ],
          orderItems: {
            some: { productId: product.id },
          },
        },
        select: { id: true },
      }),
      prisma.review.findFirst({
        where: { productId: product.id, userId: session.user.id },
        select: { id: true },
      }),
    ]);

    if (!verifiedOrder) {
      return NextResponse.json(
        { error: "Only verified customers who have purchased this item can write a review." },
        { status: 403 },
      );
    }

    if (existingReview) {
      return NextResponse.json(
        { error: "You have already reviewed this product." },
        { status: 409 },
      );
    }
  }

  const authorName = session.user.name?.trim() || session.user.email.split("@")[0] || "Verified Buyer";

  let review;
  try {
    review = await prisma.review.create({
      data: {
        productId: product.id,
        userId: session.user.id,
        authorName,
        rating: parsed.data.rating,
        comment: parsed.data.comment,
        isVerified: true,
        isApproved: true,
      },
      select: {
        id: true,
        authorName: true,
        rating: true,
        comment: true,
        isVerified: true,
        createdAt: true,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { error: "You have already reviewed this product." },
        { status: 409 },
      );
    }
    throw err;
  }

  revalidatePath(`/products/${product.slug}`);
  revalidatePath("/");

  return NextResponse.json(review, { status: 201 });
}
