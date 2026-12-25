import { NextResponse } from "next/server";
import { Resend } from "resend";
import nodemailer from "nodemailer";
import { assertNoQueryInjection, safeEmailSchema } from "@/lib/db/security";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getCachedPublicSettings } from "@/lib/settings-cache";
import { siteConfig } from "@/config/site";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`newsletter:${ip}`, { limit: 10, windowMs: 10 * 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
    assertNoQueryInjection(body);
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const rawEmail =
    body && typeof body === "object" && "email" in body
      ? String((body as { email?: unknown }).email ?? "")
      : "";
  const parsed = safeEmailSchema.safeParse(rawEmail);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const email = parsed.data;
  const settings = await getCachedPublicSettings().catch(() => null);
  const notifyTo = settings?.contactEmail || process.env.STORE_CONTACT_EMAIL || "hello@yarncraftco.com";
  const storeName = settings?.storeName || siteConfig.name;

  // Send optional subscriber notification when email provider is configured.
  const subject = `New Newsletter Subscriber — ${storeName}`;
  const text = `A new reader subscribed to ${storeName} blog updates:\n\nEmail: ${email}`;

  try {
    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: `${storeName} <onboarding@resend.dev>`,
        to: [notifyTo],
        subject,
        text,
      });
    } else if (process.env.SMTP_URL) {
      const transporter = nodemailer.createTransport({ url: process.env.SMTP_URL });
      await transporter.sendMail({
        from: `"${storeName}" <${notifyTo}>`,
        to: notifyTo,
        subject,
        text,
      });
    }
  } catch (err) {
    console.warn("Newsletter notification email skipped:", err instanceof Error ? err.message : err);
  }

  return NextResponse.json({ ok: true, message: "Thank you for subscribing!" });
}
