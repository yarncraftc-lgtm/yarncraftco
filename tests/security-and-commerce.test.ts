import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  deserializeProduct,
  deserializeSettings,
  maskSettingsSecrets,
  mergeMaskedSecrets,
  SECRET_MASK,
  toPublicProduct,
  toPublicSettings,
} from "../src/lib/serializers";
import { verifyDuitkuSignature } from "../src/lib/duitku";
import {
  verifyMidtransSignature,
  verifyPolarWebhookSignature,
  verifyStripeWebhookSignature,
  verifyXenditWebhookToken,
} from "../src/lib/gateways";
import { generateOpaqueToken, hashToken, safeCompareStrings } from "../src/lib/tokens";
import { canTransitionOrderStatus } from "../src/lib/payments";
import { escapeHtml, renderReceiptHtml } from "../src/lib/email";
import { resolveSafeLocalPath, sanitizeUploadFilename } from "../src/lib/storage";
import { checkRateLimit, resetRateLimit } from "../src/lib/rate-limit";
import { getEffectivePrice, isShopSaleActive } from "../src/lib/pricing";
import {
  formatPdfTextToMarkdown,
  parseMarkdownFileToDraft,
  parseStudioContentBlocks,
} from "../src/modules/blog-studio/markdown-utils";

test("toPublicProduct strips fileKey and internal metadata", () => {
  const row = {
    id: "prod_1",
    slug: "notion-kit",
    title: "Notion Kit",
    shortDescription: "Short",
    description: "Long",
    priceIDR: 99000,
    salePriceIDR: 79000,
    images: JSON.stringify(["https://example.com/a.png"]),
    fileKey: "products/secret-file.zip",
    fileName: "secret-file.zip",
    fileSize: 12345,
    fileMime: "application/zip",
    seoTitle: "SEO Title",
    seoDescription: "SEO Desc",
    isActive: true,
    viewCount: 42,
    tags: JSON.stringify(["template"]),
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const full = deserializeProduct(row);
  assert.equal(full.fileKey, "products/secret-file.zip");

  const pub = toPublicProduct(row);
  assert.equal("fileKey" in pub, false);
  assert.equal("fileName" in pub, false);
  assert.equal("fileSize" in pub, false);
  assert.equal("fileMime" in pub, false);
  assert.equal("deletedAt" in pub, false);
  assert.equal(pub.slug, "notion-kit");
});

test("toPublicSettings strips secrets and mask/merge preserves stored secrets", () => {
  const settingsRow = {
    id: "default-settings",
    storeName: "Wimboro Store",
    storeLogoUrl: null,
    contactEmail: "help@wimboro.test",
    payment: JSON.stringify({
      activeGateway: "duitku",
      duitku: { merchantCode: "M123", apiKey: "super-secret-key" },
      autoQris: { workerUrl: "https://worker.test", apiKey: "qris-secret" },
    }),
    storage: JSON.stringify({
      provider: "r2",
      accountId: "acc1",
      accessKey: "r2-access",
      secretKey: "r2-secret",
    }),
    policy: JSON.stringify({ downloadExpiryHours: 72, maxDownloads: 3 }),
    shopSaleEnabled: true,
    shopSalePercent: 25,
    shopSaleLabel: "Flash Sale",
    shopSaleEndsAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const pub = toPublicSettings(settingsRow);
  assert.ok(pub);
  assert.equal(pub.activeGateway, "duitku");
  assert.equal(JSON.stringify(pub).includes("super-secret-key"), false);
  assert.equal(JSON.stringify(pub).includes("r2-secret"), false);

  const masked = maskSettingsSecrets(deserializeSettings(settingsRow));
  assert.equal((masked.payment.duitku as Record<string, unknown>).apiKey, SECRET_MASK);
  assert.equal(masked.storage.secretKey, SECRET_MASK);

  const merged = mergeMaskedSecrets(
    { duitku: { merchantCode: "M456", apiKey: SECRET_MASK } },
    deserializeSettings(settingsRow).payment,
  );
  assert.equal((merged.duitku as Record<string, unknown>).merchantCode, "M456");
  assert.equal((merged.duitku as Record<string, unknown>).apiKey, "super-secret-key");
});

test("Duitku callback signature uses official MD5(merchantCode+amount+merchantOrderId+apiKey)", () => {
  const merchantCode = "DS1234";
  const amount = "79000";
  const merchantOrderId = "INV-20261212-ABCD";
  const apiKey = "duitku-secret";
  const signature = crypto
    .createHash("md5")
    .update(`${merchantCode}${amount}${merchantOrderId}${apiKey}`)
    .digest("hex");

  assert.equal(
    verifyDuitkuSignature({ merchantCode, amount, merchantOrderId, apiKey, signature }),
    true,
  );
  assert.equal(
    verifyDuitkuSignature({ merchantCode, amount: "1000", merchantOrderId, apiKey, signature }),
    false,
  );
});

test("Stripe webhook signature verification enforces HMAC and timestamp tolerance", () => {
  const secret = "whsec_test_123";
  const rawBody = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
  const now = Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${now}.${rawBody}`)
    .digest("hex");

  assert.equal(
    verifyStripeWebhookSignature({
      rawBody,
      signatureHeader: `t=${now},v1=${sig}`,
      webhookSecret: secret,
    }),
    true,
  );

  // Tampered body fails
  assert.equal(
    verifyStripeWebhookSignature({
      rawBody: `${rawBody} `,
      signatureHeader: `t=${now},v1=${sig}`,
      webhookSecret: secret,
    }),
    false,
  );

  // Expired timestamp fails
  const oldTs = now - 600;
  const oldSig = crypto
    .createHmac("sha256", secret)
    .update(`${oldTs}.${rawBody}`)
    .digest("hex");
  assert.equal(
    verifyStripeWebhookSignature({
      rawBody,
      signatureHeader: `t=${oldTs},v1=${oldSig}`,
      webhookSecret: secret,
    }),
    false,
  );
});

test("Midtrans SHA-512 and Xendit callback token verification", () => {
  const serverKey = "SB-Mid-server-xyz";
  const orderId = "INV-1";
  const statusCode = "200";
  const grossAmount = "79000.00";
  const signatureKey = crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");

  assert.equal(
    verifyMidtransSignature({ orderId, statusCode, grossAmount, serverKey, signatureKey }),
    true,
  );
  assert.equal(
    verifyMidtransSignature({
      orderId,
      statusCode,
      grossAmount: "100.00",
      serverKey,
      signatureKey,
    }),
    false,
  );

  assert.equal(
    verifyXenditWebhookToken({ callbackTokenHeader: "tok_abc", expectedToken: "tok_abc" }),
    true,
  );
  assert.equal(
    verifyXenditWebhookToken({ callbackTokenHeader: "wrong", expectedToken: "tok_abc" }),
    false,
  );
});

test("Order status state machine blocks downgrading paid orders", () => {
  assert.equal(canTransitionOrderStatus("pending", "paid"), true);
  assert.equal(canTransitionOrderStatus("paid", "refunded"), true);
  assert.equal(canTransitionOrderStatus("paid", "pending"), false);
  assert.equal(canTransitionOrderStatus("paid", "failed"), false);
  assert.equal(canTransitionOrderStatus("refunded", "paid"), false);
});

test("Token hashing and receipt HTML escaping", () => {
  const raw = generateOpaqueToken(24);
  const hashed = hashToken(raw);
  assert.notEqual(raw, hashed);
  assert.equal(hashed.length, 64);
  assert.equal(safeCompareStrings(hashed, hashToken(raw)), true);

  assert.equal(escapeHtml(`<script>alert("xss")</script>`), "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  const html = renderReceiptHtml({
    storeName: `Store <1>`,
    customerName: `<img src=x onerror=alert(1)>`,
    orderNumber: "INV-1",
    total: 50000,
    downloadLinks: [],
  });
  assert.equal(html.includes("<img"), false);
  assert.equal(html.includes("&lt;img"), true);
});

test("Storage path traversal and upload filename validation", () => {
  assert.throws(() => resolveSafeLocalPath("../../etc/passwd"));
  const safePath = resolveSafeLocalPath("products/kit.zip");
  assert.equal(safePath.endsWith("products/kit.zip"), true);

  assert.throws(() => sanitizeUploadFilename("evil.exe"));
  assert.equal(sanitizeUploadFilename("My Cool Kit!!.ZIP").fileName, "my-cool-kit.zip");
});

test("Rate limiter blocks after limit and resets", () => {
  const key = `test-bucket-${Date.now()}`;
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10000 }).allowed, true);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10000 }).allowed, true);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10000 }).allowed, false);
  resetRateLimit(key);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10000 }).allowed, true);
});

test("Whole-shop sale pricing calculates best discount and respects expiration", () => {
  const activeSale = {
    enabled: true,
    percent: 30,
    label: "Spring Sale",
    endsAt: new Date(Date.now() + 3600_000).toISOString(),
  };
  assert.equal(isShopSaleActive(activeSale), true);

  // Shop sale (30% off 100,000 = 70,000) beats item sale (80,000)
  const bestShop = getEffectivePrice({ priceIDR: 100000, salePriceIDR: 80000 }, activeSale);
  assert.equal(bestShop.effectivePriceIDR, 70000);
  assert.equal(bestShop.isShopSaleApplied, true);
  assert.equal(bestShop.discountPercent, 30);

  // Item sale (50,000) beats shop sale (70,000)
  const bestItem = getEffectivePrice({ priceIDR: 100000, salePriceIDR: 50000 }, activeSale);
  assert.equal(bestItem.effectivePriceIDR, 50000);
  assert.equal(bestItem.isShopSaleApplied, false);
  assert.equal(bestItem.discountPercent, 50);

  // Expired shop sale is ignored
  const expiredSale = {
    enabled: true,
    percent: 40,
    label: "Expired",
    endsAt: new Date(Date.now() - 3600_000).toISOString(),
  };
  assert.equal(isShopSaleActive(expiredSale), false);
  const regular = getEffectivePrice({ priceIDR: 100000, salePriceIDR: null }, expiredSale);
  assert.equal(regular.effectivePriceIDR, 100000);
  assert.equal(regular.isShopSaleApplied, false);
});

test("Polar.sh Standard Webhooks signature verification enforces HMAC-SHA256 and timestamp", () => {
  const secret = "polar_whs_test_secret_12345";
  const webhookId = "msg_polar_001";
  const now = String(Math.floor(Date.now() / 1000));
  const rawBody = JSON.stringify({
    type: "order.paid",
    data: { id: "ord_123", metadata: { orderNumber: "INV-20261212-POLAR" } },
  });

  const validSig = crypto
    .createHmac("sha256", Buffer.from(secret, "utf8"))
    .update(`${webhookId}.${now}.${rawBody}`, "utf8")
    .digest("base64");

  assert.equal(
    verifyPolarWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp: now,
      webhookSignature: `v1,${validSig}`,
      webhookSecret: secret,
    }),
    true,
  );

  // Tampered payload fails
  assert.equal(
    verifyPolarWebhookSignature({
      rawBody: `${rawBody} `,
      webhookId,
      webhookTimestamp: now,
      webhookSignature: `v1,${validSig}`,
      webhookSecret: secret,
    }),
    false,
  );

  // Replay with old timestamp fails
  const oldTs = String(Math.floor(Date.now() / 1000) - 600);
  const oldSig = crypto
    .createHmac("sha256", Buffer.from(secret, "utf8"))
    .update(`${webhookId}.${oldTs}.${rawBody}`, "utf8")
    .digest("base64");
  assert.equal(
    verifyPolarWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp: oldTs,
      webhookSignature: `v1,${oldSig}`,
      webhookSecret: secret,
    }),
    false,
  );
});

test("Isolated Blog Studio parses Markdown frontmatter, PDF text, affiliate & store product embeds", () => {
  const mdDraft = parseMarkdownFileToDraft(
    `---\ntitle: Free Turtle Pattern\nexcerpt: Easy sea turtle guide\n---\n\n# Ignored\n\n[[product:graceful-turtle]]\n\n[[affiliate:Clover Hook|https://amzn.to/abc|Buy on Amazon|Best 3.5mm hook]]`,
    "turtle.md",
  );
  assert.equal(mdDraft.title, "Free Turtle Pattern");
  assert.equal(mdDraft.slug, "free-turtle-pattern");
  assert.equal(mdDraft.excerpt, "Easy sea turtle guide");

  const blocks = parseStudioContentBlocks(mdDraft.content);
  assert.equal(blocks.some((b) => b.type === "product" && b.slug === "graceful-turtle"), true);
  assert.equal(
    blocks.some(
      (b) =>
        b.type === "affiliate" &&
        b.title === "Clover Hook" &&
        b.url === "https://amzn.to/abc" &&
        b.buttonLabel === "Buy on Amazon",
    ),
    true,
  );

  const pdfDraft = formatPdfTextToMarkdown(
    "Bear Amigurumi Guide\n\nMATERIALS\n- Velvet yarn\n- 4mm hook\n\nStart with a magic ring of 6 stitches.",
    "bear-guide.pdf",
  );
  assert.equal(pdfDraft.title, "Bear Amigurumi Guide");
  assert.equal(pdfDraft.content.includes("## MATERIALS"), true);
  assert.equal(pdfDraft.sourceType, "pdf");
});
