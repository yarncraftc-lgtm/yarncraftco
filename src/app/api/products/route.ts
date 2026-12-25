import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toPublicProduct } from "@/lib/serializers";
import {
  parseBoundedPagination,
  safeSearchQuerySchema,
  safeTagSchema,
} from "@/lib/db/security";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const searchParsed = safeSearchQuerySchema.safeParse(searchParams.get("q") ?? "");
  const tagParsed = safeTagSchema.safeParse(searchParams.get("tag") ?? "");

  if (!searchParsed.success || !tagParsed.success) {
    return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
  }

  const searchQuery = searchParsed.data;
  const tag = tagParsed.data;
  const { take, skip } = parseBoundedPagination(
    searchParams.get("limit"),
    searchParams.get("offset"),
    100,
  );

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
