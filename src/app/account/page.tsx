import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, Star } from "lucide-react";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deserializeOrder } from "@/lib/orders";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { formatIDR } from "@/lib/currency";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EtsyFooter, EtsyHeader } from "@/components/storefront/storefront-chrome";
import { SignOutButton } from "@/components/auth/signout-button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Account & Downloads",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const session = await getServerAuthSession();
  if (!session?.user) {
    redirect("/?auth=signin&callbackUrl=/account");
  }

  const userEmail = (session.user.email ?? "").toLowerCase();
  const [settings, orderRecords] = await Promise.all([
    getCachedPublicSettings(),
    prisma.order.findMany({
      where: {
        OR: [
          { userId: session.user.id },
          ...(userEmail ? [{ customerEmail: userEmail }] : []),
        ],
      },
      take: 100,
      include: {
        downloadTokens: {
          select: {
            id: true,
            productId: true,
            expiresAt: true,
            maxDownloads: true,
            timesDownloaded: true,
          },
        },
        orderItems: { include: { product: { select: { slug: true, title: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="min-h-screen bg-white text-[#222222]">
      <EtsyHeader settings={settings} />

      <main className="container mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-col justify-between gap-4 border-b border-[#EAEAEA] pb-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-serif text-2xl font-semibold sm:text-3xl">
              My Purchases &amp; Downloads
            </h1>
            <p className="mt-1 text-sm text-[#595959]">
              Signed in as <span className="font-medium text-[#222222]">{session.user.email}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(session.user.role === "ADMIN" || session.user.role === "STAFF") && (
              <Button variant="outline" className="rounded-full" asChild>
                <Link href="/admin">Admin Console</Link>
              </Button>
            )}
            <SignOutButton />
          </div>
        </div>

        {orderRecords.length === 0 ? (
          <Card className="rounded-2xl border-[#EAEAEA] bg-[#F7F5F2]">
            <CardContent className="space-y-4 py-12 text-center">
              <p className="font-medium text-[#222222]">No purchases yet</p>
              <p className="text-sm text-[#595959]">
                Once you purchase a digital product, your instant downloads and review links will
                appear right here.
              </p>
              <Button className="rounded-full bg-[#222222] text-white hover:bg-[#3a3a3a]" asChild>
                <Link href="/">Browse Digital Store</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-5">
            {orderRecords.map((order) => {
              const normalized = deserializeOrder(order);
              const isPaid = order.status === "paid";

              return (
                <Card key={order.id} className="rounded-2xl border-[#EAEAEA]">
                  <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="text-base font-semibold">
                        Order {order.orderNumber}
                      </CardTitle>
                      <p className="text-xs text-[#595959]">
                        {new Date(order.createdAt).toLocaleDateString("en-US", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}{" "}
                        - Total {formatIDR(order.totalIDR)}
                      </p>
                    </div>
                    <Badge variant={isPaid ? "default" : "secondary"} className="w-fit uppercase">
                      {order.status}
                    </Badge>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {order.orderItems.length > 0 ? (
                      <div className="divide-y divide-[#EAEAEA]">
                        {order.orderItems.map((item) => {
                          const token = order.downloadTokens.find(
                            (t) => t.productId === item.productId,
                          );
                          const remaining = token
                            ? Math.max(0, token.maxDownloads - token.timesDownloaded)
                            : 0;
                          const isExpired = token ? token.expiresAt.getTime() < Date.now() : true;
                          const canDownload = isPaid && Boolean(token) && remaining > 0 && !isExpired;

                          return (
                            <div
                              key={item.id}
                              className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div>
                                <Link
                                  href={`/products/${item.product.slug}`}
                                  className="font-medium text-[#222222] hover:underline"
                                >
                                  {item.title}
                                </Link>
                                <p className="text-xs text-[#595959]">
                                  {formatIDR(item.priceIDR)}
                                  {item.quantity > 1 ? ` x ${item.quantity}` : ""}
                                  {token && isPaid ? ` - ${remaining} downloads left` : ""}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {isPaid && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1.5 rounded-full"
                                    asChild
                                  >
                                    <Link href={`/products/${item.product.slug}#reviews`}>
                                      <Star className="h-3.5 w-3.5" />
                                      <span>Write a review</span>
                                    </Link>
                                  </Button>
                                )}

                                {canDownload && (
                                  <form method="POST" action="/api/orders/download">
                                    <input
                                      type="hidden"
                                      name="orderNumber"
                                      value={order.orderNumber}
                                    />
                                    <input
                                      type="hidden"
                                      name="accessToken"
                                      value={order.accessToken}
                                    />
                                    <input
                                      type="hidden"
                                      name="productId"
                                      value={item.productId}
                                    />
                                    <Button
                                      type="submit"
                                      size="sm"
                                      className="gap-1.5 rounded-full bg-[#222222] text-white hover:bg-[#3a3a3a]"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      <span>Download</span>
                                    </Button>
                                  </form>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-[#595959]">
                        {normalized.items.map((i) => i.title).join(", ")}
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <EtsyFooter settings={settings} />
    </div>
  );
}
