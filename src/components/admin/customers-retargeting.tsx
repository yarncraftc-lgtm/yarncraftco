"use client";

import { useMemo, useState } from "react";
import { Download, Mail, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { formatIDR } from "@/lib/currency";
import type { CustomerSummary } from "@/app/api/admin/customers/route";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function CustomersRetargeting({
  customers,
  emailConfigured,
}: {
  customers: CustomerSummary[];
  emailConfigured: boolean;
}) {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<"all" | "paid" | "pending">("all");
  const [subject, setSubject] = useState("Special Discount Just for You!");
  const [discountLabel, setDiscountLabel] = useState("Save 20% on all digital products this week");
  const [message, setMessage] = useState(
    "Thank you for visiting our digital store! We are running a limited-time shop sale across all templates, ebooks, and creative kits. Grab your next digital download today.",
  );
  const [sending, setSending] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.email.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.products.join(" ").toLowerCase().includes(q)
      );
    });
  }, [customers, search]);

  const paidCount = customers.filter((c) => c.paidOrders > 0).length;
  const pendingCount = customers.filter((c) => c.paidOrders === 0 && c.pendingOrders > 0).length;

  const handleExportCsv = () => {
    const header = ["Name", "Email", "Phone", "Total Orders", "Paid Orders", "Total Spent (IDR)", "Last Order"];
    const rows = filtered.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      `"${c.email}"`,
      `"${c.phone ?? ""}"`,
      String(c.totalOrders),
      String(c.paidOrders),
      String(c.totalSpentIDR),
      `"${c.lastOrderAt}"`,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "customer-emails-retargeting.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendCampaign = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    try {
      const response = await fetch("/api/admin/customers/retarget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          segment,
          subject,
          discountLabel,
          message,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to send retargeting email");
      }

      if (!data.transportConfigured) {
        toast.info(
          `Logged ${data.sentCount} recipients (configure RESEND_API_KEY or SMTP_URL to deliver real emails)`,
        );
      } else {
        toast.success(`Discount email sent to ${data.sentCount} customers`);
      }
    } catch (error) {
      toast.error("Campaign failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Customers &amp; Discount Retargeting</h1>
          <p className="text-sm text-muted-foreground">
            Customer emails collected from purchases and checkouts for discount campaigns.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="gap-1.5"
        >
          <Download className="h-4 w-4" />
          <span>Export Emails (CSV)</span>
        </Button>
      </div>

      {!emailConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <strong>Email transport not configured:</strong> Add <code>RESEND_API_KEY</code> or{" "}
          <code>SMTP_URL</code> in Vercel Environment Variables to send real purchase receipts and
          retargeting campaigns.
        </div>
      )}

      {/* Retargeting Email Composer */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="h-4 w-4 text-[#3D6B59]" />
            <span>Send Discount / Retargeting Email</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSendCampaign} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Target Audience</Label>
                <Select
                  value={segment}
                  onValueChange={(v) => setSegment(v as "all" | "paid" | "pending")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Customers ({customers.length})</SelectItem>
                    <SelectItem value="paid">Paid Buyers Only ({paidCount})</SelectItem>
                    <SelectItem value="pending">Pending / Unpaid Checkouts ({pendingCount})</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="campaign-discount">Discount Highlight Banner</Label>
                <Input
                  id="campaign-discount"
                  value={discountLabel}
                  onChange={(e) => setDiscountLabel(e.target.value)}
                  placeholder="e.g. 20% OFF Whole Shop Sale"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-subject">Email Subject</Label>
              <Input
                id="campaign-subject"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="campaign-message">Message</Label>
              <Textarea
                id="campaign-message"
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={sending || customers.length === 0} className="gap-1.5">
              <Send className="h-4 w-4" />
              <span>{sending ? "Sending..." : "Send Retargeting Email"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Customer Email Directory */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-[#3D6B59]" />
            <span>Customer Email List ({filtered.length})</span>
          </CardTitle>
          <Input
            placeholder="Search by email, name, or product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64"
          />
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Email (Retargeting)</TableHead>
                <TableHead>Orders</TableHead>
                <TableHead>Total Spent</TableHead>
                <TableHead>Products</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((customer) => (
                <TableRow key={customer.email}>
                  <TableCell className="font-medium">{customer.name}</TableCell>
                  <TableCell className="font-mono text-xs">{customer.email}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={customer.paidOrders > 0 ? "default" : "secondary"}>
                        {customer.paidOrders} paid
                      </Badge>
                      {customer.pendingOrders > 0 && (
                        <Badge variant="outline">{customer.pendingOrders} pending</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="font-semibold">
                    {formatIDR(customer.totalSpentIDR)}
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                    {customer.products.join(", ")}
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    No customer emails recorded yet. Customer emails appear automatically as soon as
                    an order is created.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
