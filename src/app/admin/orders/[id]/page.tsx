import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { deserializeOrder } from "@/lib/orders";
import { OrderDetail } from "@/components/admin/order-detail";

export const dynamic = "force-dynamic";

interface OrderDetailPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  const { id } = await params;
  const [orderRecord, tokens] = await Promise.all([
    prisma.order.findUnique({ where: { id } }),
    prisma.downloadToken.findMany({
      where: { orderId: id },
      include: { product: { select: { title: true } } },
    }),
  ]);

  if (!orderRecord) {
    notFound();
  }

  const order = deserializeOrder(orderRecord);

  return <OrderDetail order={order} tokens={tokens} />;
}
