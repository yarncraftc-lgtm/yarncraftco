"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { PublicBlogCategory } from "@/lib/blog-categories";

interface HeaderCategoryNavProps {
  initialCategories?: PublicBlogCategory[];
}

export function HeaderCategoryNav({ initialCategories }: HeaderCategoryNavProps) {
  const pathname = usePathname();
  const [categories, setCategories] = useState<PublicBlogCategory[]>(initialCategories ?? []);
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) {
      setCategories(initialCategories);
      return;
    }
    let active = true;
    fetch("/api/blog/categories")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: PublicBlogCategory[]) => {
        if (active && Array.isArray(data)) {
          setCategories(data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [initialCategories]);

  // Close dropdown on navigation change
  useEffect(() => {
    setOpenSlug(null);
  }, [pathname]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!openSlug) return;
    const handlePointer = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenSlug(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenSlug(null);
    };
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [openSlug]);

  const activeCategory = categories.find((c) => c.slug === openSlug) ?? null;

  return (
    <div ref={navRef} className="relative border-t border-[#F4E1E8] bg-[#FFF8FA]/95">
      <nav
        aria-label="Primary navigation"
        className="container mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5 text-xs font-medium text-[#4B4742] sm:gap-1.5 sm:px-6 sm:text-sm"
      >
        <Link
          href="/"
          className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
            pathname === "/"
              ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
              : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
          }`}
        >
          Home
        </Link>

        {categories.map((cat) => {
          const isOpen = openSlug === cat.slug;
          const isCurrent = pathname?.startsWith(`/blog/category/${cat.slug}`);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setOpenSlug(isOpen ? null : cat.slug)}
              aria-expanded={isOpen}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 transition-colors ${
                isOpen || isCurrent
                  ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
                  : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
              }`}
            >
              <span>{cat.name}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  isOpen ? "rotate-180 text-[#D44D7A]" : "text-[#8A7B81]"
                }`}
              />
            </button>
          );
        })}

        <span className="mx-1 hidden h-4 w-px shrink-0 bg-[#EED6DF] sm:inline-block" aria-hidden="true" />

        <Link
          href="/shop"
          className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
            pathname === "/shop" || pathname?.startsWith("/products")
              ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
              : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
          }`}
        >
          Shop
        </Link>
        <Link
          href="/about"
          className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
            pathname === "/about"
              ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
              : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
          }`}
        >
          About Us
        </Link>
        <Link
          href="/contact"
          className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
            pathname === "/contact"
              ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
              : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
          }`}
        >
          Contact Us
        </Link>
        <Link
          href="/privacy-policy"
          className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
            pathname === "/privacy-policy"
              ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
              : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
          }`}
        >
          Privacy Policy
        </Link>
        <Link
          href="/terms"
          className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
            pathname === "/terms"
              ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
              : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
          }`}
        >
          Terms
        </Link>
        <Link
          href="/disclaimer"
          className={`shrink-0 rounded-full px-3 py-1 transition-colors ${
            pathname === "/disclaimer"
              ? "bg-[#FCE8EF] font-semibold text-[#D44D7A]"
              : "hover:bg-[#FCE8EF]/60 hover:text-[#241A1E]"
          }`}
        >
          Disclaimer
        </Link>
      </nav>

      {/* Mega Dropdown Panel — rendered outside overflow-x-auto so it never clips */}
      {activeCategory && (
        <div className="absolute inset-x-0 top-full z-40 border-b border-[#EED6DF] bg-white shadow-[0_14px_34px_rgba(36,26,30,0.09)]">
          <div className="container mx-auto max-w-7xl px-4 py-5 sm:px-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="max-w-xs shrink-0 space-y-2">
                <p className="text-[11px] font-semibold tracking-wider text-[#B53762] uppercase">
                  Blog Category
                </p>
                <h2 className="font-serif text-xl font-bold text-[#241A1E]">
                  {activeCategory.name}
                </h2>
                {activeCategory.description && (
                  <p className="text-xs leading-relaxed text-[#64575C]">
                    {activeCategory.description}
                  </p>
                )}
                <Link
                  href={`/blog/category/${activeCategory.slug}`}
                  onClick={() => setOpenSlug(null)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#D44D7A] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#B53762]"
                >
                  <span>
                    View All {activeCategory.name}
                    {activeCategory.postCount > 0 ? ` (${activeCategory.postCount})` : ""}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="flex-1">
                <p className="mb-2.5 text-[11px] font-semibold tracking-wider text-[#8A7B81] uppercase">
                  Sub-Categories
                </p>
                {activeCategory.children.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#EFE0E5] bg-[#FDF9FA] px-4 py-5 text-xs text-[#6B7280]">
                    No sub-categories yet. Add them from Admin → Blog Studio → Manage Categories.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {activeCategory.children.map((sub) => (
                      <Link
                        key={sub.id}
                        href={`/blog/category/${activeCategory.slug}/${sub.slug}`}
                        onClick={() => setOpenSlug(null)}
                        className="group flex flex-col rounded-xl border border-[#F2E0E7] bg-[#FFF9FB] px-3.5 py-3 transition-all hover:border-[#D44D7A] hover:bg-white hover:shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#241A1E] group-hover:text-[#D44D7A]">
                            {sub.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-[#FCE8EF] px-2 py-0.5 text-[10px] font-semibold text-[#8C2449]">
                            {sub.postCount}
                          </span>
                        </div>
                        {sub.description && (
                          <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-[#64575C]">
                            {sub.description}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
