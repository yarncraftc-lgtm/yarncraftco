import { prisma } from "@/lib/prisma";
import { subDays, subHours, startOfDay } from "date-fns";

export async function getDashboardMetrics() {
  const now = new Date();
  const start24h = subHours(now, 24);
  const start7d = subDays(now, 7);
  const start30d = subDays(now, 30);
  const startToday = startOfDay(now);

  const [
    revTodayAgg,
    rev7dAgg,
    rev30dAgg,
    allOrdersCount,
    paidOrdersCount,
    paidOrders24h,
    views24h,
    checkouts24h,
    totalViewsAgg,
    recentOrdersRaw,
    uniqueCustomersRows,
    topProductSalesRows,
    topViewedProducts,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: { status: "paid", createdAt: { gte: startToday } },
      _sum: { totalIDR: true },
    }),
    prisma.order.aggregate({
      where: { status: "paid", createdAt: { gte: start7d } },
      _sum: { totalIDR: true },
    }),
    prisma.order.aggregate({
      where: { status: "paid", createdAt: { gte: start30d } },
      _sum: { totalIDR: true },
      _count: { _all: true },
    }),
    prisma.order.count(),
    prisma.order.count({ where: { status: "paid" } }),
    prisma.order.count({ where: { status: "paid", createdAt: { gte: start24h } } }),
    prisma.analyticsEvent.count({ where: { eventType: "view", createdAt: { gte: start24h } } }),
    prisma.analyticsEvent.count({ where: { eventType: "checkout", createdAt: { gte: start24h } } }),
    prisma.product.aggregate({
      where: { deletedAt: null },
      _sum: { viewCount: true },
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerEmail: true,
        totalIDR: true,
        status: true,
        paymentGateway: true,
        createdAt: true,
      },
    }),
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(DISTINCT LOWER(TRIM("customerEmail"))) AS count
      FROM "Order"
      WHERE TRIM("customerEmail") <> ''
    `,
    prisma.$queryRaw<
      Array<{
        productId: string;
        title: string;
        count: bigint;
        revenue: bigint;
        views: number;
      }>
    >`
      SELECT
        oi."productId" AS "productId",
        COALESCE(p."title", MAX(oi."title")) AS "title",
        COALESCE(SUM(oi."quantity"), 0)::bigint AS "count",
        COALESCE(SUM(oi."priceIDR" * oi."quantity"), 0)::bigint AS "revenue",
        COALESCE(p."viewCount", 0) AS "views"
      FROM "OrderItem" oi
      INNER JOIN "Order" o ON o."id" = oi."orderId"
      LEFT JOIN "Product" p ON p."id" = oi."productId"
      WHERE o."status" = 'paid' AND o."createdAt" >= ${start30d}
      GROUP BY oi."productId", p."title", p."viewCount"
      ORDER BY "revenue" DESC, "views" DESC
      LIMIT 6
    `,
    prisma.product.findMany({
      where: { deletedAt: null },
      orderBy: { viewCount: "desc" },
      take: 6,
      select: { id: true, title: true, viewCount: true },
    }),
  ]);

  const revenueToday = revTodayAgg._sum.totalIDR ?? 0;
  const revenue7d = rev7dAgg._sum.totalIDR ?? 0;
  const revenue30d = rev30dAgg._sum.totalIDR ?? 0;
  const paidOrders30dCount = rev30dAgg._count._all;

  const avgOrderValue = paidOrders30dCount > 0 ? revenue30d / paidOrders30dCount : 0;
  const conversionRate = allOrdersCount > 0 ? paidOrdersCount / allOrdersCount : 0;
  const totalViews = totalViewsAgg._sum.viewCount ?? 0;
  const uniqueCustomers = Number(uniqueCustomersRows[0]?.count ?? 0);

  const topProducts = topProductSalesRows.map((row) => ({
    productId: row.productId,
    title: row.title,
    count: Number(row.count),
    revenue: Number(row.revenue),
    views: Number(row.views),
  }));

  if (topProducts.length < 6) {
    const seen = new Set(topProducts.map((p) => p.productId));
    for (const p of topViewedProducts) {
      if (topProducts.length >= 6) break;
      if (seen.has(p.id)) continue;
      topProducts.push({
        productId: p.id,
        title: p.title,
        count: 0,
        revenue: 0,
        views: p.viewCount,
      });
    }
  }

  return {
    revenueToday,
    revenue7d,
    revenue30d,
    totalOrders: allOrdersCount,
    paidOrders: paidOrdersCount,
    paidOrders24h,
    conversionRate,
    avgOrderValue,
    views24h,
    totalViews,
    checkouts24h,
    uniqueCustomers,
    topProducts,
    recentOrders: recentOrdersRaw.map((o) => ({
      ...o,
      createdAt: o.createdAt.toISOString(),
    })),
    emailConfigured: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL),
    generatedAt: now.toISOString(),
  };
}

export type DashboardMetrics = Awaited<ReturnType<typeof getDashboardMetrics>>;
