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

export async function getCustomerDirectory(limit = 500): Promise<CustomerSummary[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      email: string;
      name: string | null;
      phone: string | null;
      totalOrders: bigint;
      paidOrders: bigint;
      pendingOrders: bigint;
      totalSpentIDR: bigint;
      lastOrderAt: Date;
      products: string[] | null;
    }>
  >`
    WITH order_agg AS (
      SELECT
        LOWER(TRIM("customerEmail")) AS "email",
        (ARRAY_AGG(NULLIF(TRIM("customerName"), '') ORDER BY "createdAt" DESC))[1] AS "name",
        (ARRAY_AGG(NULLIF(TRIM("customerPhone"), '') ORDER BY "createdAt" DESC))[1] AS "phone",
        COUNT(*)::bigint AS "totalOrders",
        COUNT(*) FILTER (WHERE "status" = 'paid')::bigint AS "paidOrders",
        COUNT(*) FILTER (WHERE "status" = 'pending')::bigint AS "pendingOrders",
        COALESCE(SUM("totalIDR") FILTER (WHERE "status" = 'paid'), 0)::bigint AS "totalSpentIDR",
        MAX("createdAt") AS "lastOrderAt"
      FROM "Order"
      WHERE TRIM("customerEmail") <> ''
      GROUP BY LOWER(TRIM("customerEmail"))
      ORDER BY "totalSpentIDR" DESC, "lastOrderAt" DESC
      LIMIT ${limit}
    ),
    product_agg AS (
      SELECT
        LOWER(TRIM(o."customerEmail")) AS "email",
        ARRAY_REMOVE(ARRAY_AGG(DISTINCT oi."title"), NULL) AS "products"
      FROM "Order" o
      INNER JOIN "OrderItem" oi ON oi."orderId" = o."id"
      WHERE LOWER(TRIM(o."customerEmail")) IN (SELECT "email" FROM order_agg)
      GROUP BY LOWER(TRIM(o."customerEmail"))
    )
    SELECT
      oa."email",
      oa."name",
      oa."phone",
      oa."totalOrders",
      oa."paidOrders",
      oa."pendingOrders",
      oa."totalSpentIDR",
      oa."lastOrderAt",
      COALESCE(pa."products", ARRAY[]::text[]) AS "products"
    FROM order_agg oa
    LEFT JOIN product_agg pa ON pa."email" = oa."email"
    ORDER BY oa."totalSpentIDR" DESC, oa."lastOrderAt" DESC
  `;

  return rows.map((row) => ({
    email: row.email,
    name: row.name || row.email.split("@")[0],
    phone: row.phone ?? null,
    totalOrders: Number(row.totalOrders),
    paidOrders: Number(row.paidOrders),
    pendingOrders: Number(row.pendingOrders),
    totalSpentIDR: Number(row.totalSpentIDR),
    lastOrderAt: row.lastOrderAt.toISOString(),
    products: row.products ?? [],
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
