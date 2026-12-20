"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { LogOut, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { YarnCraftBrand } from "@/components/brand/yarncraftco-logo";

const links = [
  { href: "/admin", label: "Analytics" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/blog", label: "Blog" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/settings", label: "Settings" },
];

interface AdminNavigationProps {
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function AdminNavigation({ user }: AdminNavigationProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
        <div className="flex items-center gap-8">
          <Link href="/admin" className="flex items-center">
            <YarnCraftBrand markClassName="h-7 w-7" textClassName="text-lg sm:text-lg" />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Admin navigation">
            {links.map((link) => {
              const active =
                link.href === "/admin" ? pathname === "/admin" : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#111827] text-white"
                      : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="hidden rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F9FAFB] md:inline-flex"
          >
            View Store
          </Link>
          <div className="hidden h-5 w-px bg-[#E5E7EB] md:block" />
          <div className="hidden text-right md:block">
            <p className="text-xs font-semibold text-[#111827]">{user.name ?? "Admin"}</p>
            <p className="text-[11px] text-[#6B7280]">{user.email}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="hidden text-xs text-[#4B5563] hover:text-[#111827] md:inline-flex"
            onClick={() => signOut({ callbackUrl: "/" })}
          >
            Sign Out
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="border-[#E5E7EB] md:hidden">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Open menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col bg-white p-0">
              <SheetHeader className="border-b border-[#E5E7EB] px-6 py-5 text-left">
                <SheetTitle className="flex items-center">
                  <YarnCraftBrand markClassName="h-7 w-7" textClassName="text-lg sm:text-lg" />
                </SheetTitle>
                <p className="text-xs text-[#6B7280]">Store administration</p>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <nav className="flex flex-col gap-1">
                  {links.map((link) => {
                    const active =
                      link.href === "/admin"
                        ? pathname === "/admin"
                        : pathname.startsWith(link.href);
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-[#111827] text-white"
                            : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]",
                        )}
                      >
                        {link.label}
                      </Link>
                    );
                  })}
                  <Link
                    href="/"
                    onClick={() => setOpen(false)}
                    className="mt-2 rounded-lg border border-[#E5E7EB] px-3 py-2 text-center text-sm font-medium text-[#374151]"
                  >
                    View Store
                  </Link>
                </nav>
              </div>
              <div className="border-t border-[#E5E7EB] px-6 py-4">
                <div className="mb-3">
                  <p className="text-sm font-medium text-[#111827]">{user.name ?? "Admin"}</p>
                  <p className="text-xs text-[#6B7280]">{user.email}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full justify-start gap-2 border-[#E5E7EB]"
                  onClick={() => {
                    setOpen(false);
                    signOut({ callbackUrl: "/" });
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
