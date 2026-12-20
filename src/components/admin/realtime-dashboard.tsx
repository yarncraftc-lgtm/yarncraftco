"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  DollarSign,
  Eye,
  Mail,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { formatIDR } from "@/lib/currency";
import type { DashboardMetrics } from "@/lib/metrics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function RealtimeDashboard({ initialMetrics }: { initialMetrics: DashboardMetrics }) {
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics);
  const [isRefreshing, setRefreshing] = useState(false);
  const inFlightRef = useRef(false);

  const refreshMetrics = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/metrics", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as DashboardMetrics;
        setMetrics(data);
      }
    } catch {
      // Ignore transient polling errors
    } finally {
      inFlightRef.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void refreshMetrics();
    }, 30_000);
    return () => clearInterval(timer);
  }, [refreshMetrics]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111827] sm:text-2xl">
            Store Analytics
          </h1>
          <p className="mt-1 text-xs text-[#6B7280]">
            Auto-refreshes every 30s · Last updated{" "}
            {new Date(metrics.generatedAt).toLocaleTimeString("en-US")}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button variant="outline" size="sm" asChild className="flex-1 border-[#E5E7EB] bg-white sm:flex-initial">
            <Link href="/admin/customers" className="gap-1.5">
              <Mail className="h-4 w-4" />
              <span>Customers</span>
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshMetrics()}
            disabled={isRefreshing}
            className="flex-1 gap-1.5 border-[#E5E7EB] bg-white sm:flex-initial"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {!metrics.emailConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <strong>Email delivery notice:</strong> Configure <code>RESEND_API_KEY</code> or{" "}
          <code>SMTP_URL</code> in your environment variables to automatically deliver purchase
          receipts and discount retargeting emails.
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Revenue Today"
          value={formatIDR(metrics.revenueToday)}
          sub={`${metrics.paidOrders24h} paid orders in last 24h`}
          icon={<DollarSign className="h-4 w-4 text-muted-foreground" />}
        />
        <MetricCard
          title="Revenue (30 Days)"
          value={formatIDR(metrics.revenue30d)}
          sub={`7d: ${formatIDR(metrics.revenue7d)}`}
          icon={<TrendingUp className="h-4 w-4 text-muted-foreground" />}
        />
        <MetricCard
          title="Product Views"
          value={metrics.totalViews.toLocaleString("en-US")}
          sub={`${metrics.views24h} views & ${metrics.checkouts24h} checkouts (24h)`}
          icon={<Eye className="h-4 w-4 text-muted-foreground" />}
        />
        <MetricCard
          title="Customers & Conversion"
          value={`${metrics.uniqueCustomers} buyers`}
          sub={`${(metrics.conversionRate * 100).toFixed(1)}% paid conversion - AOV ${formatIDR(Math.round(metrics.avgOrderValue))}`}
          icon={<Users className="h-4 w-4 text-muted-foreground" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Top Products by Views & Sales */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-[#3D6B59]" />
              <span>Product Performance (Views &amp; 30d Sales)</span>
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/products">Manage</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {metrics.topProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No product data yet.</p>
            ) : (
              <ul className="divide-y">
                {metrics.topProducts.map((product) => (
                  <li
                    key={product.productId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{product.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {product.views} views - {product.count} sold (30d)
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold">
                      {formatIDR(product.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Live Recent Orders & Emails */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingBag className="h-4 w-4 text-[#3D6B59]" />
              <span>Recent Orders &amp; Customer Emails</span>
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/orders">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {metrics.recentOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No orders yet.</p>
            ) : (
              <ul className="divide-y">
                {metrics.recentOrders.map((order) => (
                  <li
                    key={order.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="block truncate text-sm font-medium hover:underline"
                      >
                        {order.customerName || order.orderNumber}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {order.customerEmail} - {order.orderNumber}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold">{formatIDR(order.totalIDR)}</p>
                      <Badge
                        variant={order.status === "paid" ? "default" : "secondary"}
                        className="mt-0.5 text-[10px] uppercase"
                      >
                        {order.status}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  sub,
  icon,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title}
        </CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-bold">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  );
}
