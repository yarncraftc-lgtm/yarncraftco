import { Resend } from "resend";
import nodemailer from "nodemailer";
import type { Order, Settings } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deserializeOrder } from "@/lib/orders";
import { deserializeSettings } from "@/lib/serializers";
import { siteConfig } from "@/config/site";
import { getAppBaseUrl } from "@/lib/env";
import { formatIDR } from "@/lib/currency";

const resendApiKey = process.env.RESEND_API_KEY;
const smtpUrl = process.env.SMTP_URL;

const resendClient = resendApiKey ? new Resend(resendApiKey) : null;
const mailer = smtpUrl
  ? nodemailer.createTransport({
      url: smtpUrl,
      pool: true,
      maxConnections: 5,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    })
  : null;

export interface DownloadEmailLink {
  title: string;
  url: string;
  expiresAt: Date;
  remaining: number;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendOrderReceiptEmail(
  orderId: string,
  issuedLinks?: Array<{
    title: string;
    token: string;
    expiresAt: Date;
    remaining: number;
  }>,
  prefetched?: {
    order?: Order | null;
    settings?: Settings | null;
  },
) {
  const orderRecord =
    prefetched?.order ??
    (await prisma.order.findUnique({
      where: { id: orderId },
    }));

  if (!orderRecord) {
    return;
  }

  const order = deserializeOrder(orderRecord);
  const { customer } = order;

  if (!customer.email) {
    return;
  }

  const settingsRecord =
    prefetched?.settings !== undefined
      ? prefetched.settings
      : await prisma.settings.findFirst({ orderBy: { createdAt: "desc" } });
  const settings = settingsRecord ? deserializeSettings(settingsRecord) : null;
  const appUrl = getAppBaseUrl();

  const downloadLinks: DownloadEmailLink[] = (issuedLinks ?? []).map((item) => ({
    title: item.title,
    url: `${appUrl}/download/${encodeURIComponent(item.token)}`,
    expiresAt: item.expiresAt,
    remaining: item.remaining,
  }));

  const successUrl = `${appUrl}/success?orderNumber=${encodeURIComponent(order.orderNumber)}&token=${encodeURIComponent(order.accessToken)}`;

  const storeName = settings?.storeName ?? siteConfig.name;
  const html = renderReceiptHtml({
    storeName,
    customerName: customer.name || customer.email,
    orderNumber: order.orderNumber,
    total: order.totalIDR,
    downloadLinks,
    successUrl,
  });

  const subject = `[${storeName}] Purchase Receipt ${order.orderNumber}`;
  const fromAddress = settings?.contactEmail || "onboarding@resend.dev";

  if (resendClient) {
    await resendClient.emails.send({
      from: fromAddress,
      to: customer.email,
      subject,
      html,
    });
    return;
  }

  if (mailer) {
    await mailer.sendMail({
      from: fromAddress,
      to: customer.email,
      subject,
      html,
    });
    return;
  }

  console.info("[sendOrderReceiptEmail] Email transport not configured. Intended payload:", {
    to: customer.email,
    subject,
    linkCount: downloadLinks.length,
  });
}

export function renderReceiptHtml({
  storeName,
  customerName,
  orderNumber,
  total,
  downloadLinks,
  successUrl,
}: {
  storeName: string;
  customerName: string;
  orderNumber: string;
  total: number;
  downloadLinks: DownloadEmailLink[];
  successUrl?: string;
}) {
  const formattedTotal = formatIDR(total);

  const linksHtml = downloadLinks
    .map(
      (link) => `
        <li>
          <p><strong>${escapeHtml(link.title)}</strong></p>
          <p><a href="${escapeHtml(link.url)}">Download file</a></p>
          <p>Expires: ${escapeHtml(link.expiresAt.toLocaleString("en-US"))}</p>
          <p>Downloads remaining: ${link.remaining}</p>
        </li>
      `,
    )
    .join("\n");

  const orderPageHtml = successUrl
    ? `<p>View your order status and downloads anytime on your <a href="${escapeHtml(successUrl)}">order page</a>.</p>`
    : "";

  return `
    <div>
      <h2>${escapeHtml(storeName)}</h2>
      <p>Hi ${escapeHtml(customerName)},</p>
      <p>Thank you for your purchase! Here are your details for order <strong>${escapeHtml(orderNumber)}</strong>.</p>
      <p>Total paid: ${escapeHtml(formattedTotal)}</p>
      <h3>Download Links</h3>
      <ul>${linksHtml}</ul>
      ${orderPageHtml}
      <p>Enjoy your digital products!</p>
    </div>
  `;
}

export function isEmailTransportConfigured(): boolean {
  return Boolean(resendClient || mailer);
}

export async function sendRetargetingEmail({
  to,
  customerName,
  storeName,
  fromEmail,
  subject,
  message,
  discountLabel,
  storeUrl,
}: {
  to: string;
  customerName: string;
  storeName: string;
  fromEmail?: string | null;
  subject: string;
  message: string;
  discountLabel?: string;
  storeUrl: string;
}): Promise<{ delivered: boolean }> {
  const html = `
    <div style="font-family: sans-serif; color: #222222; max-width: 600px; line-height: 1.6;">
      <h2 style="color: #3D6B59;">${escapeHtml(storeName)}</h2>
      <p>Hi ${escapeHtml(customerName || "there")},</p>
      ${
        discountLabel
          ? `<div style="background: #E6F0EC; padding: 12px 16px; border-radius: 10px; font-weight: bold; margin: 16px 0;">${escapeHtml(discountLabel)}</div>`
          : ""
      }
      <p style="white-space: pre-line;">${escapeHtml(message)}</p>
      <p style="margin-top: 20px;">
        <a href="${escapeHtml(storeUrl)}" style="display: inline-block; background: #222222; color: #ffffff; padding: 10px 20px; border-radius: 999px; text-decoration: none; font-weight: bold;">
          Shop Digital Goods
        </a>
      </p>
    </div>
  `;

  const from = fromEmail || "onboarding@resend.dev";

  if (resendClient) {
    await resendClient.emails.send({ from, to, subject, html });
    return { delivered: true };
  }

  if (mailer) {
    await mailer.sendMail({ from, to, subject, html });
    return { delivered: true };
  }

  console.info("[sendRetargetingEmail] Email transport not configured. Intended recipient:", {
    to,
    subject,
  });
  return { delivered: false };
}

export async function sendRetargetingEmailsBatch(
  recipients: Array<{ email: string; name: string }>,
  {
    storeName,
    fromEmail,
    subject,
    message,
    discountLabel,
    storeUrl,
  }: {
    storeName: string;
    fromEmail?: string | null;
    subject: string;
    message: string;
    discountLabel?: string;
    storeUrl: string;
  },
): Promise<{ sent: number; failed: number }> {
  const from = fromEmail || "onboarding@resend.dev";
  const buildHtml = (customerName: string) => `
    <div style="font-family: sans-serif; color: #222222; max-width: 600px; line-height: 1.6;">
      <h2 style="color: #3D6B59;">${escapeHtml(storeName)}</h2>
      <p>Hi ${escapeHtml(customerName || "there")},</p>
      ${
        discountLabel
          ? `<div style="background: #E6F0EC; padding: 12px 16px; border-radius: 10px; font-weight: bold; margin: 16px 0;">${escapeHtml(discountLabel)}</div>`
          : ""
      }
      <p style="white-space: pre-line;">${escapeHtml(message)}</p>
      <p style="margin-top: 20px;">
        <a href="${escapeHtml(storeUrl)}" style="display: inline-block; background: #222222; color: #ffffff; padding: 10px 20px; border-radius: 999px; text-decoration: none; font-weight: bold;">
          Shop Digital Goods
        </a>
      </p>
    </div>
  `;

  let sent = 0;
  let failed = 0;

  // Use Resend Batch API (up to 100 emails per HTTP request) when available
  if (resendClient) {
    const CHUNK_SIZE = 100;
    for (let i = 0; i < recipients.length; i += CHUNK_SIZE) {
      const chunk = recipients.slice(i, i + CHUNK_SIZE);
      try {
        await resendClient.batch.send(
          chunk.map((r) => ({
            from,
            to: r.email,
            subject,
            html: buildHtml(r.name),
          })),
        );
        sent += chunk.length;
      } catch (err) {
        console.error("Resend batch send failed", err);
        failed += chunk.length;
      }
    }
    return { sent, failed };
  }

  // Otherwise use bounded concurrency (5 in parallel) over pooled SMTP
  const CONCURRENCY = 5;
  for (let i = 0; i < recipients.length; i += CONCURRENCY) {
    const batch = recipients.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map((r) =>
        sendRetargetingEmail({
          to: r.email,
          customerName: r.name,
          storeName,
          fromEmail,
          subject,
          message,
          discountLabel,
          storeUrl,
        }),
      ),
    );
    for (const res of results) {
      if (res.status === "fulfilled" && res.value.delivered) sent += 1;
      else failed += 1;
    }
  }

  return { sent, failed };
}
