"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Copy, ExternalLink, Loader2, Lock, ShieldCheck, X, Zap } from "lucide-react";
import { formatIDR } from "@/lib/currency";
import {
  checkoutSchema,
  type AutoQrisPaymentAction,
  type CheckoutLineItem,
  type CheckoutResponse,
  type CheckoutValues,
  type ManualPaymentAction,
  type PaymentAction,
  type RedirectPaymentAction,
} from "@/lib/checkout-schema";

export {
  checkoutSchema,
  type AutoQrisPaymentAction,
  type CheckoutLineItem,
  type CheckoutResponse,
  type CheckoutValues,
  type ManualPaymentAction,
  type PaymentAction,
  type RedirectPaymentAction,
};

export function formatGatewayLabel(gateway: string) {
  switch (gateway) {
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

export function CheckoutSheet({
  isOpen,
  onOpenChange,
  items,
  form,
  onSubmit,
  isSubmitting,
  checkoutResult,
  onResetResult,
}: {
  isOpen: boolean;
  onOpenChange: (value: boolean) => void;
  items: CheckoutLineItem[];
  form: UseFormReturn<CheckoutValues>;
  onSubmit: (values: CheckoutValues) => void;
  isSubmitting: boolean;
  activeGateway?: string;
  checkoutResult?: CheckoutResponse | null;
  onResetResult?: () => void;
}) {
  const totalIDR = items.reduce((sum, item) => sum + item.unitPriceIDR * item.quantity, 0);
  const currentStep = checkoutResult ? 2 : 1;

  useEffect(() => {
    if (!isOpen || !checkoutResult) {
      return;
    }
    if (checkoutResult.paymentAction?.type !== "redirect" || !checkoutResult.paymentAction.url) {
      return;
    }

    const targetUrl = checkoutResult.paymentAction.url;
    const timer = window.setTimeout(() => {
      window.location.assign(targetUrl);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [isOpen, checkoutResult]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[88dvh] w-[calc(100vw-1.5rem)] max-w-md flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-xl border-[#EAEAEA] bg-white p-4 shadow-2xl sm:p-6"
      >
        <div className="flex min-w-0 items-start justify-between gap-3 border-b border-[#EAEAEA] pb-3">
          <DialogHeader className="min-w-0 flex-1 space-y-1 text-left">
            <DialogTitle className="font-serif text-lg text-[#222222] sm:text-xl">
              {currentStep === 1 ? "Express Checkout" : "Complete Payment"}
            </DialogTitle>
            <DialogDescription className="line-clamp-2 break-words text-xs text-[#595959]">
              {currentStep === 1
                ? items.length === 1
                  ? `Instant digital download — ${items[0].title}`
                  : `Instant digital download — ${items.length} items`
                : `Order ${checkoutResult?.orderNumber ?? ""}`}
            </DialogDescription>
          </DialogHeader>

          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close checkout"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F5] text-[#222222] transition-colors hover:bg-[#EAEAEA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Visual Step Progress */}
        <div className="flex min-w-0 items-center gap-1.5 pt-0.5 text-[11px] font-medium sm:gap-2 sm:text-xs">
          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                currentStep > 1
                  ? "bg-[#15803D] text-white"
                  : "bg-[#C2593F] text-white"
              }`}
            >
              {currentStep > 1 ? <Check className="h-3 w-3" /> : "1"}
            </span>
            <span className={currentStep >= 1 ? "text-[#222222]" : "text-[#757575]"}>
              Details
            </span>
          </div>
          <div className={`h-[2px] flex-1 rounded-full ${currentStep >= 2 ? "bg-[#C2593F]" : "bg-[#EAEAEA]"}`} />
          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                currentStep === 2
                  ? "bg-[#C2593F] text-white"
                  : "bg-[#EAEAEA] text-[#757575]"
              }`}
            >
              2
            </span>
            <span className={currentStep >= 2 ? "text-[#222222]" : "text-[#757575]"}>
              Payment
            </span>
          </div>
          <div className="h-[2px] flex-1 rounded-full bg-[#EAEAEA]" />
          <div className="flex items-center gap-1.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EAEAEA] text-[11px] font-bold text-[#757575]">
              3
            </span>
            <span className="text-[#757575]">Download</span>
          </div>
        </div>

        {currentStep === 2 && checkoutResult ? (
          <div className="mt-2 space-y-4">
            {checkoutResult.paymentAction?.type === "redirect" ? (
              <div className="space-y-4 rounded-2xl border border-[#EAEAEA] bg-[#F7F5F2] p-5 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#EAF7EE] text-[#15803D]">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-[#222222]">
                    Taking you to secure payment...
                  </h3>
                  <p className="text-xs text-[#595959]">
                    Order <span className="font-mono font-semibold text-[#222222]">{checkoutResult.orderNumber}</span>
                  </p>
                </div>
                <div className="space-y-2 pt-1">
                  <a
                    href={checkoutResult.paymentAction.url}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#222222] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3a3a3a]"
                  >
                    <Lock className="h-4 w-4" />
                    <span>Continue to Payment</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {onResetResult && (
                    <button
                      type="button"
                      onClick={onResetResult}
                      className="w-full rounded-full py-1.5 text-xs font-medium text-[#595959] hover:text-[#222222]"
                    >
                      Edit details
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <CheckoutResult result={checkoutResult} />
            )}
          </div>
        ) : (
          items.length > 0 && (
            <form className="mt-1 min-w-0 space-y-3.5" onSubmit={form.handleSubmit(onSubmit)} noValidate>
              <div className="min-w-0 overflow-hidden rounded-lg border border-[#EAEAEA] bg-[#F7F5F2] px-3">
                <div className="divide-y divide-[#EAEAEA]">
                  {items.map((item) => (
                    <div
                      key={item.productId}
                      className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[#222222]">{item.title}</p>
                        <p className="text-xs text-[#595959]">
                          Digital download · Qty {item.quantity}
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold text-[#222222]">
                        {formatIDR(item.unitPriceIDR * item.quantity)}
                      </p>
                    </div>
                  ))}
                  <div className="flex items-center justify-between py-2.5 text-sm font-bold text-[#222222]">
                    <span>Total due</span>
                    <span className="text-base">{formatIDR(totalIDR)}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="checkout-name">Full Name</Label>
                <Input
                  id="checkout-name"
                  autoComplete="name"
                  placeholder="Your full name"
                  className="h-10 rounded-xl"
                  {...form.register("name")}
                />
                {form.formState.errors.name && (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="checkout-email">Email for Instant Download</Label>
                <Input
                  id="checkout-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="h-10 rounded-xl"
                  {...form.register("email")}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="checkout-phone">Phone / WhatsApp (optional)</Label>
                <Input
                  id="checkout-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+1 555 123 4567"
                  className="h-10 rounded-xl"
                  {...form.register("phone")}
                />
              </div>

              <Button
                type="submit"
                size="lg"
                className="h-11 w-full rounded-full bg-[#222222] text-sm font-semibold text-white hover:bg-[#3a3a3a]"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Preparing secure payment...</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <Lock className="h-4 w-4" />
                    <span>Pay now · {formatIDR(totalIDR)}</span>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </Button>

              <div className="flex items-center justify-center gap-4 pt-0.5 text-[11px] text-[#595959]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" />
                  <span>Encrypted checkout</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Zap className="h-3.5 w-3.5 text-[#C2593F]" />
                  <span>Instant download</span>
                </span>
              </div>
            </form>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CheckoutResult({ result }: { result: CheckoutResponse | null }) {
  const router = useRouter();
  const containerRef = useRef<HTMLElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [paid, setPaid] = useState(false);
  const [expired, setExpired] = useState(false);
  const inFlightRef = useRef(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  const action = result?.paymentAction;

  const formatAutoQrisAmount = useCallback((value: string) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? formatIDR(numeric) : value;
  }, []);

  useEffect(() => {
    if (!action || action.type !== "auto_qris") {
      setQrDataUrl(null);
      return;
    }

    let cancelled = false;
    import("qrcode")
      .then((mod) => mod.default.toDataURL(action.qrString, { errorCorrectionLevel: "M", width: 280 }))
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) toast.error("Failed to generate dynamic QR code");
      });

    return () => {
      cancelled = true;
    };
  }, [action]);

  const verifyPayment = useCallback(
    async (showFeedback: boolean) => {
      if (!result || !action || action.type !== "auto_qris") {
        return;
      }
      if (inFlightRef.current) {
        return;
      }
      inFlightRef.current = true;

      if (showFeedback) {
        setVerifying(true);
      }

      try {
        const response = await fetch("/api/payments/auto-qris/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderNumber: result.orderNumber,
            accessToken: result.accessToken,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error ?? "Payment verification failed");
        }

        if (data.paid) {
          setPaid(true);
          toast.success("Payment verified");
          router.push(
            `/success?orderNumber=${encodeURIComponent(result.orderNumber)}&token=${encodeURIComponent(result.accessToken)}`,
          );
        } else if (data.expired) {
          setExpired(true);
          if (showFeedback) {
            toast.error("Payment window expired. Please create a new order.");
          }
        } else if (showFeedback) {
          toast.info("No payment detected yet");
        }
      } catch (error) {
        if (showFeedback) {
          toast.error(
            error instanceof Error ? error.message : "Unable to check payment status",
          );
        }
      } finally {
        inFlightRef.current = false;
        if (showFeedback) {
          setVerifying(false);
        }
      }
    },
    [action, result, router],
  );

  useEffect(() => {
    if (!result || !action || action.type !== "auto_qris" || paid || expired) {
      return;
    }

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void verifyPayment(false);
    }, 10000);

    return () => clearInterval(interval);
  }, [action, expired, paid, result, verifyPayment]);

  const handleCopyCombined = async () => {
    if (!action || action.type !== "auto_qris") return;
    try {
      await navigator.clipboard.writeText(action.amounts.combined);
      setCopiedAmount(true);
      toast.success("Amount copied");
      setTimeout(() => setCopiedAmount(false), 2000);
    } catch {
      toast.error("Failed to copy amount");
    }
  };

  if (!result) return null;

  return (
    <section
      ref={containerRef}
      aria-live="polite"
      className="rounded-2xl border border-[#EAEAEA] bg-[#F7F5F2] p-5 sm:p-6"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Order created</p>
          <h3 className="text-lg font-semibold break-all sm:text-xl">
            Order {result.orderNumber}
          </h3>
          <p className="text-sm text-muted-foreground">
            Gateway: {formatGatewayLabel(result.paymentGateway)}
          </p>
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <a href={result.successUrl}>View Order Status</a>
          </Button>
        </div>

        <div className="space-y-4 text-sm md:max-w-md">
          {action?.type === "manual" && (
            <div className="space-y-2 rounded-xl border bg-background p-4">
              <p className="font-medium">Payment Instructions</p>
              <p className="text-muted-foreground">{action.instructions}</p>
              {action.qrImageUrl && (
                <Image
                  src={action.qrImageUrl}
                  alt="Payment QR Code"
                  width={200}
                  height={200}
                  className="mt-2 h-48 w-48 rounded-lg border object-cover"
                />
              )}
            </div>
          )}

          {action?.type === "redirect" && action.url && (
            <Button asChild size="lg" className="w-full rounded-full sm:w-auto">
              <a href={action.url}>Continue to Payment</a>
            </Button>
          )}

          {action?.type === "auto_qris" && (
            <div className="space-y-4 rounded-xl border bg-background p-4">
              <div className="space-y-3">
                <p className="font-medium">Scan Dynamic QRIS</p>
                {qrDataUrl ? (
                  <Image
                    src={qrDataUrl}
                    alt="Dynamic QRIS"
                    width={240}
                    height={240}
                    className="mx-auto h-52 w-52 rounded-lg border bg-white object-contain p-3 sm:h-60 sm:w-60"
                  />
                ) : (
                  <div className="mx-auto flex h-52 w-52 items-center justify-center rounded-lg border bg-muted sm:h-60 sm:w-60">
                    <p className="text-xs text-muted-foreground">Generating QR...</p>
                  </div>
                )}
                <p className="text-xs text-muted-foreground break-all">
                  Payment Reference: <span className="font-medium">{action.orderReference}</span>
                </p>
                {action.instructions && (
                  <p className="rounded-md bg-muted p-2 text-sm text-muted-foreground">
                    {action.instructions}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <p className="font-medium">Payment Details</p>
                <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
                  <p>
                    <span className="text-muted-foreground">Subtotal:</span>{" "}
                    <span className="font-semibold">
                      {formatAutoQrisAmount(action.amounts.original)}
                    </span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Unique Code:</span>{" "}
                    <span className="font-semibold">
                      {formatAutoQrisAmount(action.amounts.unique)}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      <span className="text-muted-foreground">Total Due:</span>{" "}
                      <span className="font-semibold text-primary">
                        {formatAutoQrisAmount(action.amounts.combined)}
                      </span>
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyCombined}
                      className="h-8 gap-1.5 rounded-full"
                    >
                      {copiedAmount ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedAmount ? "Copied" : "Copy Amount"}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  className="w-full rounded-full sm:w-auto"
                  onClick={() => verifyPayment(true)}
                  disabled={verifying || paid}
                >
                  {verifying
                    ? "Checking..."
                    : paid
                      ? "Payment Verified"
                      : "I have paid"}
                </Button>
                {!paid && (
                  <p className="text-xs text-muted-foreground">
                    Automatically checks every 10 seconds.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
