import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toPublicProduct } from "@/lib/serializers";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const searchQuery = searchParams.get("q")?.trim();
  const tag = searchParams.get("tag")?.trim()?.toLowerCase();
  const limitParam = Number(searchParams.get("limit") ?? "100");
  const offsetParam = Number(searchParams.get("offset") ?? "0");
  const take = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 100) : 100;
  const skip = Number.isFinite(offsetParam) ? Math.max(Math.trunc(offsetParam), 0) : 0;

  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      ...(searchQuery
        ? {
            OR: [
              { title: { contains: searchQuery, mode: "insensitive" } },
              { shortDescription: { contains: searchQuery, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(tag
        ? {
            tags: { contains: tag, mode: "insensitive" },
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take,
    skip,
  });

  const normalized = products.map(toPublicProduct);

  const filtered = tag
    ? normalized.filter((product) =>
        product.tags.map((value) => value.toLowerCase()).includes(tag),
      )
    : normalized;

  return NextResponse.json(filtered, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
