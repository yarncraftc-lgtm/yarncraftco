import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { deserializeOrder } from "@/lib/orders";
import { deserializeSettings } from "@/lib/serializers";
import { updateOrderFromWebhook } from "@/lib/payments";
import { formatIDR } from "@/lib/currency";
import { safeCompareStrings } from "@/lib/tokens";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PurchaseTracker } from "@/components/storefront/purchase-tracker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Status",
  robots: { index: false, follow: false },
};

interface SuccessPageProps {
  searchParams: Promise<{
    orderNumber?: string;
    token?: string;
    checkout_id?: string;
  }>;
}

async function verifyPendingPolarOrder(orderNumber: string, checkoutId: string) {
  try {
    const settingsRecord = await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
    const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
    const polarConfig = (settings?.payment?.polar as Record<string, unknown> | undefined) ?? {};
    const accessToken =
      (typeof polarConfig.accessToken === "string" && polarConfig.accessToken) ||
      process.env.POLAR_ACCESS_TOKEN ||
      "";
    if (!accessToken) return;

    const isSandbox =
      settings?.payment?.testMode === true || process.env.POLAR_ENVIRONMENT === "sandbox";
    const baseUrl = isSandbox
      ? "https://sandbox-api.polar.sh/v1/checkouts/"
      : "https://api.polar.sh/v1/checkouts/";

    const res = await fetch(`${baseUrl}${encodeURIComponent(checkoutId)}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) return;
    const data = (await res.json()) as {
      id?: string;
      status?: string;
      metadata?: { orderNumber?: string };
    };

    if (data.status === "succeeded" && data.metadata?.orderNumber === orderNumber) {
      await updateOrderFromWebhook({
        orderNumber,
        status: "paid",
        gateway: "polar",
        eventKey: `polar:checkout:${data.id ?? checkoutId}`,
        signatureValid: true,
        rawPayload: JSON.stringify(data),
        paymentReference: data.id ?? checkoutId,
      });
    }
  } catch (error) {
    console.error("Failed to verify Polar checkout on return", error);
  }
}

export default async function SuccessPage({ searchParams }: SuccessPageProps) {
  const params = await searchParams;
  const orderNumber = params.orderNumber;
  const token = params.token;
  const checkoutId = params.checkout_id;

  if (!orderNumber || !token) {
    return (
      <main className="container mx-auto max-w-3xl px-4 py-12">
        <Alert>
          <AlertTitle>Complete Order Link Required</AlertTitle>
          <AlertDescription>
            Please open this page using the full link from checkout or your confirmation email.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  let order = await prisma.order.findUnique({
    where: { orderNumber },
  });

  if (!order || !safeCompareStrings(order.accessToken, token)) {
    return (
      <main className="container mx-auto max-w-3xl px-4 py-12">
        <Alert variant="destructive">
          <AlertTitle>Order Not Found</AlertTitle>
          <AlertDescription>
            The order link is invalid or the order could not be found.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  // If returning from Polar.sh before the webhook arrives, verify checkout status immediately
  if (order.status === "pending" && order.paymentGateway === "polar" && checkoutId) {
    await verifyPendingPolarOrder(order.orderNumber, checkoutId);
    const refreshed = await prisma.order.findUnique({ where: { id: order.id } });
    if (refreshed) {
      order = refreshed;
    }
  }

  const downloadTokens = await prisma.downloadToken.findMany({
    where: { orderId: order.id },
    include: { product: { select: { title: true } } },
  });

  const normalizedOrder = deserializeOrder(order);
  const isPaid = normalizedOrder.status === "paid";

  const heading = isPaid
    ? "Thank you! Payment confirmed."
    : normalizedOrder.status === "pending"
      ? "Awaiting Payment"
      : `Order Status: ${normalizedOrder.status}`;

  return (
    <main className="container mx-auto max-w-3xl space-y-8 px-4 py-8 sm:py-12">
      {isPaid && (
        <PurchaseTracker
          transactionId={normalizedOrder.orderNumber}
          value={normalizedOrder.totalIDR}
          items={normalizedOrder.items.map((item) => ({
            item_id: item.productId,
            item_name: item.title,
            price: item.priceIDR,
            quantity: item.quantity ?? 1,
          }))}
        />
      )}
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="font-serif text-xl sm:text-2xl">{heading}</CardTitle>
            <Badge variant={isPaid ? "default" : "secondary"} className="uppercase">
              {normalizedOrder.status}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Order {normalizedOrder.orderNumber} - Total {formatIDR(normalizedOrder.totalIDR)}
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <h3 className="font-semibold">Items</h3>
            <ul className="mt-3 space-y-3">
              {normalizedOrder.items.map((item) => (
                <li key={item.productId} className="flex items-center justify-between gap-2">
                  <span>
                    {item.title}
                    {item.quantity && item.quantity > 1 ? ` (x${item.quantity})` : ""}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {formatIDR(item.priceIDR * (item.quantity ?? 1))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <Separator />
          <div className="space-y-4">
            <h3 className="font-semibold">Download Links</h3>
            {!isPaid && (
              <p className="text-sm text-muted-foreground">
                Your download links will appear here and be sent to your email once payment is
                verified.
              </p>
            )}
            {isPaid && downloadTokens.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Preparing your download links. Please refresh this page in a moment.
              </p>
            )}
            {isPaid && (
              <div className="space-y-3">
                {downloadTokens.map((dlToken) => {
                  const remaining = Math.max(0, dlToken.maxDownloads - dlToken.timesDownloaded);
                  const isExpired = dlToken.expiresAt.getTime() < Date.now();
                  const disabled = remaining <= 0 || isExpired;

                  return (
                    <div
                      key={dlToken.id}
                      className="flex flex-col gap-3 rounded-xl border p-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div>
                        <p className="font-medium">{dlToken.product.title}</p>
                        <p className="text-sm text-muted-foreground">
                          Expires {dlToken.expiresAt.toLocaleString("en-US")} - {remaining}{" "}
                          downloads left
                        </p>
                      </div>
                      <form method="POST" action="/api/orders/download">
                        <input type="hidden" name="orderNumber" value={normalizedOrder.orderNumber} />
                        <input type="hidden" name="accessToken" value={token} />
                        <input type="hidden" name="productId" value={dlToken.productId} />
                        <Button
                          type="submit"
                          disabled={disabled}
                          className="w-full gap-1.5 rounded-full md:w-auto"
                        >
                          <Download className="h-4 w-4" />
                          <span>{disabled ? "Unavailable" : "Download Now"}</span>
                        </Button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <Separator />
          <div className="flex flex-col gap-1.5">
            <Badge variant="outline" className="w-fit">
              Customer Info
            </Badge>
            <p className="font-medium">{normalizedOrder.customer.name}</p>
            <p className="text-sm text-muted-foreground">{normalizedOrder.customer.email}</p>
          </div>
        </CardContent>
      </Card>
      <div className="flex justify-center gap-3">
        {!isPaid && (
          <Button variant="outline" className="rounded-full" asChild>
            <Link
              href={`/success?orderNumber=${encodeURIComponent(normalizedOrder.orderNumber)}&token=${encodeURIComponent(token)}`}
            >
              Refresh Status
            </Link>
          </Button>
        )}
        <Button variant="ghost" className="rounded-full" asChild>
          <Link href="/">Back to Store</Link>
        </Button>
      </div>
    </main>
  );
}
