import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth-helpers";

export interface CustomerSummary {
  email: string;
  name: string;
  phone: string | null;
  totalOrders: number;
  paidOrders: number;
  pendingOrders: number;
  totalSpentIDR: number;
  lastOrderAt: string;
  products: string[];
}

/**
 * Pure ORM + application-layer aggregation.
 * Eliminates raw SQL CTEs so queries remain 100% database-agnostic
 * (PostgreSQL & MongoDB Atlas) with zero DB-side decision making.
 */
export async function getCustomerDirectory(limit = 500): Promise<CustomerSummary[]> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 1000);

  const orders = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take: 5000,
    select: {
      customerEmail: true,
      customerName: true,
      customerPhone: true,
      status: true,
      totalIDR: true,
      createdAt: true,
      orderItems: {
        select: { title: true },
      },
    },
  });

  const byEmail = new Map<
    string,
    {
      email: string;
      name: string | null;
      phone: string | null;
      totalOrders: number;
      paidOrders: number;
      pendingOrders: number;
      totalSpentIDR: number;
      lastOrderAt: Date;
      productSet: Set<string>;
    }
  >();

  for (const order of orders) {
    const email = order.customerEmail.trim().toLowerCase();
    if (!email) continue;

    const cleanName = order.customerName.trim() || null;
    const cleanPhone = order.customerPhone?.trim() || null;

    let entry = byEmail.get(email);
    if (!entry) {
      entry = {
        email,
        name: cleanName,
        phone: cleanPhone,
        totalOrders: 0,
        paidOrders: 0,
        pendingOrders: 0,
        totalSpentIDR: 0,
        lastOrderAt: order.createdAt,
        productSet: new Set<string>(),
      };
      byEmail.set(email, entry);
    } else {
      // Orders are sorted desc, so fill missing profile fields from earlier orders
      if (!entry.name && cleanName) entry.name = cleanName;
      if (!entry.phone && cleanPhone) entry.phone = cleanPhone;
      if (order.createdAt > entry.lastOrderAt) entry.lastOrderAt = order.createdAt;
    }

    entry.totalOrders += 1;
    if (order.status === "paid") {
      entry.paidOrders += 1;
      entry.totalSpentIDR += order.totalIDR;
    } else if (order.status === "pending") {
      entry.pendingOrders += 1;
    }

    for (const item of order.orderItems) {
      if (item.title) entry.productSet.add(item.title);
    }
  }

  return Array.from(byEmail.values())
    .sort((a, b) => {
      if (b.totalSpentIDR !== a.totalSpentIDR) return b.totalSpentIDR - a.totalSpentIDR;
      return b.lastOrderAt.getTime() - a.lastOrderAt.getTime();
    })
    .slice(0, safeLimit)
    .map((entry) => ({
      email: entry.email,
      name: entry.name || entry.email.split("@")[0],
      phone: entry.phone,
      totalOrders: entry.totalOrders,
      paidOrders: entry.paidOrders,
      pendingOrders: entry.pendingOrders,
      totalSpentIDR: entry.totalSpentIDR,
      lastOrderAt: entry.lastOrderAt.toISOString(),
      products: Array.from(entry.productSet),
    }));
}

export async function GET() {
  try {
    await requireAdminSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const customers = await getCustomerDirectory();
  return NextResponse.json(customers);
}
