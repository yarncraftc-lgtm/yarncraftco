"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { NormalizedOrder } from "@/lib/orders";
import { formatIDR } from "@/lib/currency";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";

const statusBadges: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  paid: "default",
  pending: "secondary",
  failed: "destructive",
  expired: "destructive",
  refunded: "outline",
};

interface OrdersTableProps {
  orders: NormalizedOrder[];
}

export function OrdersTable({ orders }: OrdersTableProps) {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [gatewayFilter, setGatewayFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const gateways = useMemo(() => {
    const unique = new Set<string>();
    orders.forEach((order) => unique.add(order.paymentGateway));
    return Array.from(unique.values());
  }, [orders]);

  const filtered = useMemo(() => {
    return orders.filter((order) => {
      const matchStatus = statusFilter === "all" || order.status === statusFilter;
      const matchGateway = gatewayFilter === "all" || order.paymentGateway === gatewayFilter;
      const keyword = search.toLowerCase();
      const matchSearch = [
        order.orderNumber,
        order.customer.email,
        order.customer.name,
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword);

      return matchStatus && matchGateway && matchSearch;
    });
  }, [orders, statusFilter, gatewayFilter, search]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <CardTitle>Orders</CardTitle>
        <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row">
          <Input
            placeholder="Search orders..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full md:w-56"
          />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-40">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
            </SelectContent>
          </Select>
          <Select value={gatewayFilter} onValueChange={setGatewayFilter}>
            <SelectTrigger className="w-full md:w-40">
              <SelectValue placeholder="Gateway" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Gateways</SelectItem>
              {gateways.map((gateway) => (
                <SelectItem key={gateway} value={gateway}>
                  {formatGatewayLabel(gateway)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {/* Mobile stacked cards */}
        <div className="space-y-3 md:hidden">
          {filtered.map((order) => (
            <div key={order.id} className="space-y-3 rounded-lg border p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold break-all">{order.orderNumber}</p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(order.createdAt), "dd MMM yyyy HH:mm")}
                  </p>
                </div>
                <Badge variant={statusBadges[order.status] ?? "secondary"}>{order.status}</Badge>
              </div>
              <div className="text-sm">
                <p className="font-medium">{order.customer.name}</p>
                <p className="text-xs text-muted-foreground break-all">{order.customer.email}</p>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">{formatIDR(order.totalIDR)}</span>
                <span className="text-xs text-muted-foreground">
                  {formatGatewayLabel(order.paymentGateway)}
                </span>
              </div>
              <Button asChild size="sm" variant="outline" className="w-full">
                <Link href={`/admin/orders/${order.id}`}>Detail</Link>
              </Button>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No orders match the current filters.
            </p>
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Gateway</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="font-medium">{order.orderNumber}</TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span>{order.customer.name}</span>
                      <span className="text-xs text-muted-foreground">{order.customer.email}</span>
                    </div>
                  </TableCell>
                  <TableCell>{formatIDR(order.totalIDR)}</TableCell>
                  <TableCell>
                    <Badge variant={statusBadges[order.status] ?? "secondary"}>{order.status}</Badge>
                  </TableCell>
                  <TableCell>{formatGatewayLabel(order.paymentGateway)}</TableCell>
                  <TableCell>
                    {format(new Date(order.createdAt), "dd MMM yyyy HH:mm")}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/admin/orders/${order.id}`}>View</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    No orders match the current filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function formatGatewayLabel(gateway: string) {
  switch (gateway) {
    case "polar":
      return "Polar.sh";
    case "stripe":
      return "Stripe";
    case "midtrans":
      return "Midtrans";
    case "xendit":
      return "Xendit";
    case "duitku":
      return "Duitku";
    case "auto-qris":
      return "Auto QRIS";
    case "manual-qris":
      return "Manual QRIS";
    default:
      return gateway;
  }
}
