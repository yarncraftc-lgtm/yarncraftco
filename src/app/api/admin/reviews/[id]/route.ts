import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";
import { recordAdminAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";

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
  const existing = await prisma.review.findUnique({
    where: { id },
    include: { product: { select: { slug: true } } },
  });

  if (!existing) {
    return NextResponse.json({ error: "Review not found" }, { status: 404 });
  }

  await prisma.review.delete({ where: { id } });

  await recordAdminAudit({
    userId: session.user?.id,
    action: "DELETE_REVIEW_ADMIN",
    targetType: "Review",
    targetId: id,
    details: { productId: existing.productId, authorName: existing.authorName },
    ipAddress: getClientIp(request),
  });

  revalidatePath("/");
  if (existing.product?.slug) {
    revalidatePath(`/products/${existing.product.slug}`);
  }

  return NextResponse.json({ deleted: true });
}
