import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const ip = getClientIp(request);

  // Deduplicate views per IP + product within a 10-minute window
  const limit = checkRateLimit(`view:${slug}:${ip}`, { limit: 1, windowMs: 10 * 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json({ counted: false });
  }

  const product = await prisma.product.findUnique({
    where: { slug },
    select: { id: true, isActive: true, deletedAt: true },
  });

  if (!product || !product.isActive || product.deletedAt) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.product.update({
      where: { id: product.id },
      data: { viewCount: { increment: 1 } },
    }),
    prisma.analyticsEvent.create({
      data: {
        productId: product.id,
        eventType: "view",
      },
    }),
  ]);

  return NextResponse.json({ counted: true });
}
