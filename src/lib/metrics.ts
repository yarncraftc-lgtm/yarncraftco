import { prisma } from "@/lib/prisma";
import { subDays, subHours, startOfDay } from "date-fns";

/**
 * Pure ORM + application-layer dashboard metrics.
 * Uses zero raw SQL so analytics behave identically on PostgreSQL and MongoDB Atlas.
 */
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
    allOrderEmails,
    paidOrders30dItems,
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
    prisma.order.findMany({
      take: 10000,
      select: { customerEmail: true },
    }),
    prisma.order.findMany({
      where: { status: "paid", createdAt: { gte: start30d } },
      take: 5000,
      select: {
        orderItems: {
          select: {
            productId: true,
            title: true,
            quantity: true,
            priceIDR: true,
            product: {
              select: { title: true, viewCount: true },
            },
          },
        },
      },
    }),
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

  const uniqueCustomerSet = new Set<string>();
  for (const row of allOrderEmails) {
    const normalized = row.customerEmail.trim().toLowerCase();
    if (normalized) uniqueCustomerSet.add(normalized);
  }
  const uniqueCustomers = uniqueCustomerSet.size;

  const productStats = new Map<
    string,
    { productId: string; title: string; count: number; revenue: number; views: number }
  >();

  for (const order of paidOrders30dItems) {
    for (const item of order.orderItems) {
      const existing = productStats.get(item.productId);
      const itemRevenue = item.priceIDR * item.quantity;
      if (existing) {
        existing.count += item.quantity;
        existing.revenue += itemRevenue;
      } else {
        productStats.set(item.productId, {
          productId: item.productId,
          title: item.product?.title || item.title,
          count: item.quantity,
          revenue: itemRevenue,
          views: item.product?.viewCount ?? 0,
        });
      }
    }
  }

  const topProducts = Array.from(productStats.values())
    .sort((a, b) => {
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return b.views - a.views;
    })
    .slice(0, 6);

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
