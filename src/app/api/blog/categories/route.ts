import { NextResponse } from "next/server";
import { getCachedBlogCategoryTree } from "@/lib/blog-categories";

export async function GET() {
  const categories = await getCachedBlogCategoryTree();
  return NextResponse.json(categories, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
