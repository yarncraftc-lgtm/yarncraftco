"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { StoreSettings } from "@/lib/serializers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

const gatewayOptions = [
  { value: "polar", label: "Polar.sh (Recommended for Digital Products)" },
  { value: "stripe", label: "Stripe" },
  { value: "manual-qris", label: "Manual QRIS" },
  { value: "midtrans", label: "Midtrans" },
  { value: "xendit", label: "Xendit" },
  { value: "duitku", label: "Duitku" },
  { value: "auto-qris", label: "Auto QRIS" },
];

const storageProviders = [
  { value: "local", label: "Managed Cloud Database (Built-in)" },
  { value: "b2", label: "Backblaze B2 (S3-Compatible)" },
  { value: "s3", label: "S3 Compatible" },
  { value: "r2", label: "Cloudflare R2" },
];

export function SettingsForm({ settings }: { settings: StoreSettings | null }) {
  const router = useRouter();
  const resolveString = (value: unknown, fallback: string) =>
    typeof value === "string" && value.length > 0 ? value : fallback;

  const resolveBoolean = (value: unknown, fallback: boolean) =>
    typeof value === "boolean" ? value : fallback;

  const resolveNumberString = (value: unknown, fallback: string) => {
    if (typeof value === "number") return String(value);
    if (typeof value === "string" && value.trim().length > 0) return value;
    return fallback;
  };

  const paymentConfig = (settings?.payment ?? {}) as Record<string, unknown>;
  const manualConfig = (paymentConfig.manual ?? {}) as Record<string, unknown>;
  const storageConfig = (settings?.storage ?? {}) as Record<string, unknown>;
  const duitkuConfig = (paymentConfig.duitku ?? {}) as Record<string, unknown>;
  const autoQrisConfig = (paymentConfig.autoQris ?? {}) as Record<string, unknown>;
  const polarConfig = (paymentConfig.polar ?? {}) as Record<string, unknown>;

  const [activeGateway, setActiveGateway] = useState<string>(
    resolveString(paymentConfig.activeGateway, "manual-qris"),
  );
  const [testMode, setTestMode] = useState<boolean>(resolveBoolean(paymentConfig.testMode, true));
  const [storeName, setStoreName] = useState(settings?.storeName ?? "YarnCraftCo");
  const [storeLogoUrl, setStoreLogoUrl] = useState(settings?.storeLogoUrl ?? "");
  const [contactEmail, setContactEmail] = useState(settings?.contactEmail ?? "support@example.com");
  const [downloadExpiryHours, setDownloadExpiryHours] = useState(
    String(settings?.policy?.downloadExpiryHours ?? 72),
  );
  const [maxDownloads, setMaxDownloads] = useState(String(settings?.policy?.maxDownloads ?? 3));

  const [shopSaleEnabled, setShopSaleEnabled] = useState<boolean>(
    Boolean(settings?.shopSaleEnabled),
  );
  const [shopSalePercent, setShopSalePercent] = useState<string>(
    String(settings?.shopSalePercent ?? 20),
  );
  const [shopSaleLabel, setShopSaleLabel] = useState<string>(
    settings?.shopSaleLabel ?? "Shop-wide Flash Sale",
  );
  const [shopSaleEndsAt, setShopSaleEndsAt] = useState<string>(
    settings?.shopSaleEndsAt
      ? new Date(settings.shopSaleEndsAt).toISOString().slice(0, 16)
      : "",
  );

  const [storageProvider, setStorageProvider] = useState(
    resolveString(storageConfig.provider, "local"),
  );
  const [storageBucket, setStorageBucket] = useState(resolveString(storageConfig.bucket, ""));
  const [storageAccessKey, setStorageAccessKey] = useState(
    resolveString(storageConfig.accessKey, ""),
  );
  const [storageSecretKey, setStorageSecretKey] = useState(
    resolveString(storageConfig.secretKey, ""),
  );
  const [storageAccountId, setStorageAccountId] = useState(
    resolveString(storageConfig.accountId, ""),
  );
  const [storageEndpoint, setStorageEndpoint] = useState(
    resolveString(storageConfig.endpoint, ""),
  );
  const [storageRegion, setStorageRegion] = useState(resolveString(storageConfig.region, "auto"));

  const [manualInstructions, setManualInstructions] = useState(
    resolveString(
      manualConfig.instructions,
      "Selesaikan pembayaran melalui QRIS dan kirim bukti ke email kami.",
    ),
  );
  const [manualQrImageUrl, setManualQrImageUrl] = useState(
    resolveString(manualConfig.qrImageUrl, ""),
  );

  const [duitkuMerchantCode, setDuitkuMerchantCode] = useState(
    resolveString(duitkuConfig.merchantCode, ""),
  );
  const [duitkuApiKey, setDuitkuApiKey] = useState(resolveString(duitkuConfig.apiKey, ""));
  const [duitkuBaseUrl, setDuitkuBaseUrl] = useState(resolveString(duitkuConfig.baseUrl, ""));
  const [duitkuPaymentMethod, setDuitkuPaymentMethod] = useState(
    resolveString(duitkuConfig.paymentMethod, ""),
  );
  const [duitkuReturnUrl, setDuitkuReturnUrl] = useState(resolveString(duitkuConfig.returnUrl, ""));
  const [duitkuCallbackUrl, setDuitkuCallbackUrl] = useState(
    resolveString(duitkuConfig.callbackUrl, ""),
  );
  const [duitkuProductDetails, setDuitkuProductDetails] = useState(
    resolveString(duitkuConfig.productDetails, ""),
  );
  const [duitkuExpiryPeriod, setDuitkuExpiryPeriod] = useState(
    resolveNumberString(duitkuConfig.expiryPeriod, "60"),
  );

  const [autoQrisWorkerUrl, setAutoQrisWorkerUrl] = useState(
    resolveString(autoQrisConfig.workerUrl, ""),
  );
  const [autoQrisApiKey, setAutoQrisApiKey] = useState(resolveString(autoQrisConfig.apiKey, ""));
  const [autoQrisStaticQris, setAutoQrisStaticQris] = useState(
    resolveString(autoQrisConfig.staticQris, ""),
  );
  const [autoQrisWebhookSecret, setAutoQrisWebhookSecret] = useState(
    resolveString(autoQrisConfig.webhookSecret, ""),
  );
  const [autoQrisCallbackUrl, setAutoQrisCallbackUrl] = useState(
    resolveString(autoQrisConfig.callbackUrl, ""),
  );

  const [stripeSecretKey, setStripeSecretKey] = useState(
    resolveString(paymentConfig.stripeSecretKey ?? paymentConfig.stripeKey, ""),
  );
  const [stripeWebhookSecret, setStripeWebhookSecret] = useState(
    resolveString(paymentConfig.stripeWebhookSecret, ""),
  );
  const [midtransServerKey, setMidtransServerKey] = useState(
    resolveString(paymentConfig.midtransServerKey, ""),
  );
  const [xenditSecretKey, setXenditSecretKey] = useState(
    resolveString(paymentConfig.xenditSecretKey ?? paymentConfig.xenditApiKey, ""),
  );
  const [xenditWebhookToken, setXenditWebhookToken] = useState(
    resolveString(paymentConfig.xenditWebhookToken ?? paymentConfig.xenditWebhookSecret, ""),
  );

  const [polarAccessToken, setPolarAccessToken] = useState(
    resolveString(polarConfig.accessToken ?? paymentConfig.polarAccessToken, ""),
  );
  const [polarProductId, setPolarProductId] = useState(
    resolveString(polarConfig.productId, ""),
  );
  const [polarWebhookSecret, setPolarWebhookSecret] = useState(
    resolveString(polarConfig.webhookSecret ?? paymentConfig.polarWebhookSecret, ""),
  );
  const [polarCurrency, setPolarCurrency] = useState(
    resolveString(polarConfig.currency, "usd"),
  );
  const [polarIdrPerUsd, setPolarIdrPerUsd] = useState(
    resolveNumberString(polarConfig.idrPerUsd, "16000"),
  );

  const [isSubmitting, setSubmitting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isChangingPassword, setChangingPassword] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const payload = {
        storeName,
        storeLogoUrl: storeLogoUrl || null,
        contactEmail,
        payment: {
          activeGateway,
          testMode,
          stripeSecretKey: stripeSecretKey || undefined,
          stripeWebhookSecret: stripeWebhookSecret || undefined,
          midtransServerKey: midtransServerKey || undefined,
          xenditSecretKey: xenditSecretKey || undefined,
          xenditWebhookToken: xenditWebhookToken || undefined,
          polar: {
            accessToken: polarAccessToken || undefined,
            productId: polarProductId || undefined,
            webhookSecret: polarWebhookSecret || undefined,
            currency: polarCurrency || "usd",
            idrPerUsd: Number(polarIdrPerUsd) || 16000,
          },
          manual: {
            instructions: manualInstructions,
            qrImageUrl: manualQrImageUrl || undefined,
          },
          duitku: {
            merchantCode: duitkuMerchantCode || undefined,
            apiKey: duitkuApiKey || undefined,
            baseUrl: duitkuBaseUrl || undefined,
            paymentMethod: duitkuPaymentMethod || undefined,
            returnUrl: duitkuReturnUrl || undefined,
            callbackUrl: duitkuCallbackUrl || undefined,
            productDetails: duitkuProductDetails || undefined,
            expiryPeriod: Number(duitkuExpiryPeriod) || undefined,
          },
          autoQris: {
            workerUrl: autoQrisWorkerUrl || undefined,
            apiKey: autoQrisApiKey || undefined,
            staticQris: autoQrisStaticQris || undefined,
            webhookSecret: autoQrisWebhookSecret || undefined,
            callbackUrl: autoQrisCallbackUrl || undefined,
          },
        },
        storage: {
          provider: storageProvider,
          bucket: storageBucket || undefined,
          accessKey: storageAccessKey || undefined,
          secretKey: storageSecretKey || undefined,
          accountId: storageAccountId || undefined,
          endpoint: storageEndpoint || undefined,
          region: storageRegion || undefined,
        },
        policy: {
          downloadExpiryHours: Number(downloadExpiryHours) || 72,
          maxDownloads: Number(maxDownloads) || 3,
        },
        shopSale: {
          enabled: shopSaleEnabled,
          percent: Math.min(90, Math.max(0, Number(shopSalePercent) || 0)),
          label: shopSaleLabel.trim() || null,
          endsAt: shopSaleEndsAt ? new Date(shopSaleEndsAt).toISOString() : null,
        },
      };

      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "Gagal menyimpan pengaturan");
      }

      toast.success("Pengaturan disimpan");
      router.refresh();
    } catch (error) {
      toast.error("Tidak dapat menyimpan pengaturan", {
        description: error instanceof Error ? error.message : "Terjadi kesalahan",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setChangingPassword(true);
    try {
      const response = await fetch("/api/admin/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? "Gagal mengubah password");
      }

      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password berhasil diperbarui");
    } catch (error) {
      toast.error("Gagal mengubah password", {
        description: error instanceof Error ? error.message : "Terjadi kesalahan",
      });
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle>Store Settings &amp; Whole-Shop Sale</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <section className="space-y-4 rounded-xl border border-[#FCE8EF] bg-[#FFF5F8] p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#222222]">Whole-Shop Sale Discount</h3>
                <p className="text-xs text-muted-foreground">
                  Run a storewide percentage discount across all digital products at once.
                </p>
              </div>
              <Switch checked={shopSaleEnabled} onCheckedChange={setShopSaleEnabled} />
            </div>
            {shopSaleEnabled && (
              <div className="grid gap-4 pt-2 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Discount (%)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={shopSalePercent}
                    onChange={(event) => setShopSalePercent(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Sale Banner Label</Label>
                  <Input
                    value={shopSaleLabel}
                    onChange={(event) => setShopSaleLabel(event.target.value)}
                    placeholder="Weekend Flash Sale"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Ends At (optional)</Label>
                  <Input
                    type="datetime-local"
                    value={shopSaleEndsAt}
                    onChange={(event) => setShopSaleEndsAt(event.target.value)}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-muted-foreground">Store Information</h3>
            <div className="space-y-2">
              <Label>Store Name</Label>
              <Input value={storeName} onChange={(event) => setStoreName(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Logo URL</Label>
              <Input value={storeLogoUrl} onChange={(event) => setStoreLogoUrl(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Contact &amp; Sender Email</Label>
              <Input value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} />
            </div>
          </section>

          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-muted-foreground">Payment Gateway</h3>
            <div className="space-y-2">
              <Label>Gateway Aktif</Label>
              <Select value={activeGateway} onValueChange={setActiveGateway}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {gatewayOptions.map((gateway) => (
                    <SelectItem key={gateway.value} value={gateway.value}>
                      {gateway.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
              <div>
                <p className="font-medium">Mode Testing</p>
                <p className="text-sm text-muted-foreground">
                  Gunakan kredensial sandbox sebelum live.
                </p>
              </div>
              <Switch checked={testMode} onCheckedChange={setTestMode} />
            </div>

            {activeGateway === "manual-qris" && (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="space-y-2">
                  <Label>Instruksi Pembayaran</Label>
                  <Textarea
                    rows={4}
                    value={manualInstructions}
                    onChange={(event) => setManualInstructions(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>QR Image URL</Label>
                  <Input
                    value={manualQrImageUrl}
                    onChange={(event) => setManualQrImageUrl(event.target.value)}
                  />
                </div>
              </div>
            )}

            {activeGateway === "stripe" && (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Stripe Secret Key (atau env STRIPE_SECRET_KEY)</Label>
                    <Input
                      type="password"
                      value={stripeSecretKey}
                      onChange={(event) => setStripeSecretKey(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Webhook Secret (atau env STRIPE_WEBHOOK_SECRET)</Label>
                    <Input
                      type="password"
                      value={stripeWebhookSecret}
                      onChange={(event) => setStripeWebhookSecret(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeGateway === "midtrans" && (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="space-y-2">
                  <Label>Midtrans Server Key (atau env MIDTRANS_SERVER_KEY)</Label>
                  <Input
                    type="password"
                    value={midtransServerKey}
                    onChange={(event) => setMidtransServerKey(event.target.value)}
                  />
                </div>
              </div>
            )}

            {activeGateway === "xendit" && (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Xendit Secret Key (atau env XENDIT_SECRET_KEY)</Label>
                    <Input
                      type="password"
                      value={xenditSecretKey}
                      onChange={(event) => setXenditSecretKey(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Webhook Verification Token (atau env XENDIT_WEBHOOK_TOKEN)</Label>
                    <Input
                      type="password"
                      value={xenditWebhookToken}
                      onChange={(event) => setXenditWebhookToken(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeGateway === "polar" && (
              <div className="space-y-4 rounded-lg border border-primary/25 bg-primary/5 p-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Polar.sh Merchant of Record Checkout</p>
                  <p className="text-xs text-muted-foreground">
                    Polar handles global taxes, VAT, and cards for digital goods. Toggle{" "}
                    <strong>Test Mode</strong> above to switch between Polar Sandbox and Production.
                    Configure your Polar webhook endpoint URL to:{" "}
                    <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px]">
                      /api/webhooks/polar
                    </code>
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Organization Access Token (or env POLAR_ACCESS_TOKEN)</Label>
                    <Input
                      type="password"
                      placeholder="polar_oat_..."
                      value={polarAccessToken}
                      onChange={(event) => setPolarAccessToken(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Checkout Product ID (or env POLAR_PRODUCT_ID)</Label>
                    <Input
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      value={polarProductId}
                      onChange={(event) => setPolarProductId(event.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2 sm:col-span-1">
                    <Label>Webhook Secret (or env POLAR_WEBHOOK_SECRET)</Label>
                    <Input
                      type="password"
                      placeholder="polar_whs_..."
                      value={polarWebhookSecret}
                      onChange={(event) => setPolarWebhookSecret(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Billing Currency</Label>
                    <Input
                      placeholder="usd"
                      value={polarCurrency}
                      onChange={(event) => setPolarCurrency(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>IDR per 1 USD (Conversion Rate)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={polarIdrPerUsd}
                      onChange={(event) => setPolarIdrPerUsd(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeGateway === "duitku" && (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Merchant Code</Label>
                    <Input
                      value={duitkuMerchantCode}
                      onChange={(event) => setDuitkuMerchantCode(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>API Key</Label>
                    <Input
                      type="password"
                      value={duitkuApiKey}
                      onChange={(event) => setDuitkuApiKey(event.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Base URL</Label>
                    <Input
                      placeholder="https://api-sandbox.duitku.com"
                      value={duitkuBaseUrl}
                      onChange={(event) => setDuitkuBaseUrl(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Payment Method</Label>
                    <Input
                      placeholder="Kosongkan untuk default"
                      value={duitkuPaymentMethod}
                      onChange={(event) => setDuitkuPaymentMethod(event.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Return URL</Label>
                    <Input
                      placeholder="Override success URL"
                      value={duitkuReturnUrl}
                      onChange={(event) => setDuitkuReturnUrl(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Callback URL</Label>
                    <Input
                      placeholder="Override webhook URL"
                      value={duitkuCallbackUrl}
                      onChange={(event) => setDuitkuCallbackUrl(event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Product Details</Label>
                  <Textarea
                    rows={2}
                    value={duitkuProductDetails}
                    onChange={(event) => setDuitkuProductDetails(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Expiry Period (minutes)</Label>
                  <Input
                    type="number"
                    value={duitkuExpiryPeriod}
                    onChange={(event) => setDuitkuExpiryPeriod(event.target.value)}
                  />
                </div>
              </div>
            )}

            {activeGateway === "auto-qris" && (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="space-y-2">
                  <Label>Worker URL</Label>
                  <Input
                    placeholder="https://your-worker-url.workers.dev"
                    value={autoQrisWorkerUrl}
                    onChange={(event) => setAutoQrisWorkerUrl(event.target.value)}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>API Key</Label>
                    <Input
                      type="password"
                      value={autoQrisApiKey}
                      onChange={(event) => setAutoQrisApiKey(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Webhook Secret</Label>
                    <Input
                      type="password"
                      value={autoQrisWebhookSecret}
                      onChange={(event) => setAutoQrisWebhookSecret(event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Static QRIS Code</Label>
                  <Input
                    value={autoQrisStaticQris}
                    onChange={(event) => setAutoQrisStaticQris(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Callback URL (optional)</Label>
                  <Input
                    placeholder="Default uses APP_BASE_URL"
                    value={autoQrisCallbackUrl}
                    onChange={(event) => setAutoQrisCallbackUrl(event.target.value)}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-muted-foreground">Storage Produk Privat</h3>
            <div className="space-y-2">
              <Label>Provider</Label>
              <Select value={storageProvider} onValueChange={setStorageProvider}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {storageProviders.map((provider) => (
                    <SelectItem key={provider.value} value={provider.value}>
                      {provider.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(storageProvider === "b2" || storageProvider === "r2" || storageProvider === "s3") && (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {storageProvider === "r2" ? (
                    <div className="space-y-2">
                      <Label>Account ID</Label>
                      <Input
                        value={storageAccountId}
                        onChange={(event) => setStorageAccountId(event.target.value)}
                        placeholder="cf_account_id"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Label>
                        {storageProvider === "b2" ? "Backblaze B2 S3 Endpoint" : "S3 Endpoint (opsional)"}
                      </Label>
                      <Input
                        value={storageEndpoint}
                        onChange={(event) => setStorageEndpoint(event.target.value)}
                        placeholder={
                          storageProvider === "b2"
                            ? "https://s3.us-east-005.backblazeb2.com"
                            : "https://s3.amazonaws.com"
                        }
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Bucket</Label>
                    <Input
                      value={storageBucket}
                      onChange={(event) => setStorageBucket(event.target.value)}
                      placeholder={storageProvider === "b2" ? "sewvelvet-pins" : "digital-store-products"}
                    />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{storageProvider === "b2" ? "Key ID" : "Access Key ID"}</Label>
                    <Input
                      type="password"
                      value={storageAccessKey}
                      onChange={(event) => setStorageAccessKey(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{storageProvider === "b2" ? "Application Key" : "Secret Access Key"}</Label>
                    <Input
                      type="password"
                      value={storageSecretKey}
                      onChange={(event) => setStorageSecretKey(event.target.value)}
                    />
                  </div>
                </div>
                {(storageProvider === "s3" || storageProvider === "b2") && (
                  <div className="space-y-2">
                    <Label>Region</Label>
                    <Input
                      value={storageRegion}
                      onChange={(event) => setStorageRegion(event.target.value)}
                      placeholder={storageProvider === "b2" ? "us-east-005" : "ap-southeast-1"}
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-muted-foreground">Kebijakan Unduhan</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Expiry (jam)</Label>
                <Input
                  type="number"
                  value={downloadExpiryHours}
                  onChange={(event) => setDownloadExpiryHours(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Max Downloads</Label>
                <Input
                  type="number"
                  value={maxDownloads}
                  onChange={(event) => setMaxDownloads(event.target.value)}
                />
              </div>
            </div>
          </section>

          <Button onClick={handleSubmit} disabled={isSubmitting} className="w-full sm:w-auto">
            {isSubmitting ? "Saving..." : "Save Settings"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Admin Account Security</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="current-password">Current Password</Label>
                <Input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-password">New Password (min. 10 characters)</Label>
                <Input
                  id="new-password"
                  type="password"
                  minLength={10}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                />
              </div>
            </div>
            <Button type="submit" variant="outline" disabled={isChangingPassword}>
              {isChangingPassword ? "Updating..." : "Change Password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
