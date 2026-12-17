import Link from "next/link";
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/tokens";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download Digital Product",
  robots: { index: false, follow: false },
};

export default async function DownloadPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tokenHash = hashToken(token);

  const downloadToken = await prisma.downloadToken.findUnique({
    where: { tokenHash },
    include: {
      product: { select: { title: true } },
      order: { select: { orderNumber: true, status: true } },
    },
  });

  if (!downloadToken) {
    return (
      <main className="container mx-auto max-w-xl px-4 py-12">
        <Alert variant="destructive">
          <AlertTitle>Invalid Download Link</AlertTitle>
          <AlertDescription>
            This link could not be found or has been replaced by a newer download link.
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  const remaining = Math.max(0, downloadToken.maxDownloads - downloadToken.timesDownloaded);
  const isExpired = downloadToken.expiresAt.getTime() < Date.now();
  const isExhausted = remaining <= 0;
  const isPaid = downloadToken.order.status === "paid";
  const canDownload = isPaid && !isExpired && !isExhausted;

  return (
    <main className="container mx-auto max-w-xl space-y-6 px-4 py-12">
      <Card>
        <CardHeader className="space-y-2">
          <Badge variant="outline" className="w-fit">
            Order {downloadToken.order.orderNumber}
          </Badge>
          <CardTitle className="font-serif text-xl">{downloadToken.product.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>
              Downloads remaining: {remaining} of {downloadToken.maxDownloads}
            </p>
            <p>Valid until: {downloadToken.expiresAt.toLocaleString("en-US")}</p>
          </div>

          {!isPaid && (
            <Alert variant="destructive">
              <AlertTitle>Payment Not Confirmed</AlertTitle>
              <AlertDescription>This order has not been marked as paid.</AlertDescription>
            </Alert>
          )}

          {isPaid && isExpired && (
            <Alert variant="destructive">
              <AlertTitle>Link Expired</AlertTitle>
              <AlertDescription>
                The download window has ended. Please contact our support team for assistance.
              </AlertDescription>
            </Alert>
          )}

          {isPaid && !isExpired && isExhausted && (
            <Alert variant="destructive">
              <AlertTitle>Download Limit Reached</AlertTitle>
              <AlertDescription>
                You have reached the maximum number of downloads for this link.
              </AlertDescription>
            </Alert>
          )}

          {canDownload && (
            <form method="POST" action={`/api/download/${encodeURIComponent(token)}`}>
              <Button type="submit" size="lg" className="w-full gap-2 rounded-full">
                <Download className="h-4 w-4" />
                <span>Download File Now</span>
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <div className="text-center">
        <Button variant="ghost" className="rounded-full" asChild>
          <Link href="/">Back to Store</Link>
        </Button>
      </div>
    </main>
  );
}
