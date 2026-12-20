import { NextResponse } from "next/server";
import { z } from "zod";
import { Resend } from "resend";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { escapeHtml } from "@/lib/email";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  email: z.string().trim().email("Please enter a valid email address").max(180),
  topic: z.enum(["order", "pattern", "dmca", "partnership", "general"]).default("general"),
  orderNumber: z.string().trim().max(60).optional(),
  message: z.string().trim().min(10, "Please enter at least 10 characters").max(3000),
});

const TOPIC_LABELS: Record<string, string> = {
  order: "Order & Download Support",
  pattern: "Pattern Question",
  dmca: "Copyright / DMCA Notice",
  partnership: "Partnership / Media",
  general: "General Inquiry",
};

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`contact:${ip}`, { limit: 5, windowMs: 15 * 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many messages sent. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const json = await request.json().catch(() => undefined);
  const parsed = contactSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please check your form details." },
      { status: 400 },
    );
  }

  const { name, email, topic, orderNumber, message } = parsed.data;
  const settings = await getCachedPublicSettings().catch(() => null);
  const toEmail = settings?.contactEmail || "hello@yarncraftco.com";
  const topicLabel = TOPIC_LABELS[topic] ?? "General Inquiry";

  // Persist inquiry in AdminAuditLog so messages are never lost even if SMTP is unconfigured
  await prisma.adminAuditLog
    .create({
      data: {
        action: "CONTACT_FORM_SUBMISSION",
        targetType: "ContactMessage",
        targetId: email.toLowerCase(),
        details: JSON.stringify({ name, email, topic: topicLabel, orderNumber: orderNumber || null, message }),
        ipAddress: ip,
      },
    })
    .catch(() => undefined);

  const html = `
    <div style="font-family: sans-serif; color: #1F1D1B; max-width: 600px; line-height: 1.6;">
      <h2 style="color: #D44D7A;">New Contact Message — YarnCraftCo</h2>
      <p><strong>Topic:</strong> ${escapeHtml(topicLabel)}</p>
      <p><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)})</p>
      ${orderNumber ? `<p><strong>Order Number:</strong> ${escapeHtml(orderNumber)}</p>` : ""}
      <hr style="border: 0; border-top: 1px solid #EAEAEA; margin: 16px 0;" />
      <p style="white-space: pre-line;">${escapeHtml(message)}</p>
    </div>
  `;

  try {
    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: toEmail,
        to: toEmail,
        replyTo: email,
        subject: `[YarnCraftCo Contact] ${topicLabel} from ${name}`,
        html,
      });
    } else if (process.env.SMTP_URL) {
      const mailer = nodemailer.createTransport({
        url: process.env.SMTP_URL,
        connectionTimeout: 10_000,
        socketTimeout: 15_000,
      });
      await mailer.sendMail({
        from: toEmail,
        to: toEmail,
        replyTo: email,
        subject: `[YarnCraftCo Contact] ${topicLabel} from ${name}`,
        html,
      });
    }
  } catch (err) {
    console.error("Failed to forward contact form email:", err);
  }

  return NextResponse.json({
    ok: true,
    message: "Thank you! Your message has been received and our team will reply within 24–48 business hours.",
  });
}
