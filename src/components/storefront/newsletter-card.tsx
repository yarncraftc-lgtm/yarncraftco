"use client";

import Image from "next/image";
import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";

interface NewsletterCardProps {
  className?: string;
}

export function NewsletterCard({ className = "" }: NewsletterCardProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;

    setStatus("loading");
    setFeedback("");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setFeedback(data.error || "Could not subscribe. Please try again.");
        return;
      }
      setStatus("success");
      setFeedback(data.message || "You're subscribed! Happy crocheting.");
      setEmail("");
    } catch {
      setStatus("error");
      setFeedback("Network error. Please try again.");
    }
  }

  return (
    <aside
      aria-label="Newsletter signup"
      className={`relative overflow-hidden rounded-2xl border border-[#F0D5DF] bg-[#F8E9EE] shadow-[0_6px_24px_rgba(212,77,122,0.06)] ${className}`}
    >
      {/* Background editorial yarn photo */}
      <Image
        src="/newsletter-yarn-ball.jpg"
        alt=""
        fill
        sizes="(max-width: 1024px) 100vw, 66vw"
        className="pointer-events-none select-none object-cover object-right"
      />

      {/* Soft blush gradient overlay ensuring crisp text contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FAEDF1] via-[#FAEDF1]/92 to-transparent sm:via-[#FAEDF1]/75"
      />

      <div className="relative z-10 flex h-full flex-col justify-center p-6 sm:p-9 lg:max-w-[68%]">
        <h3 className="font-serif text-2xl font-bold leading-tight tracking-tight text-[#241A1E] sm:text-[2rem]">
          Let&rsquo;s Keep
          <br />
          Crocheting Together!
        </h3>
        <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-[#57494E] sm:text-[15px]">
          Get more free patterns, new tutorials, and creative ideas in your inbox.
        </p>

        {status === "success" ? (
          <div className="mt-5 inline-flex max-w-md items-center gap-2 rounded-full border border-[#E7C2D0] bg-white/95 px-4 py-2.5 text-sm font-medium text-[#8C2449] shadow-xs">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D44D7A]" />
            <span>{feedback}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 max-w-md">
            <div className="flex flex-col gap-2 rounded-full bg-white p-1 shadow-[0_4px_14px_rgba(36,26,30,0.06)] ring-1 ring-[#F0DCE3] focus-within:ring-[#D44D7A] sm:flex-row sm:items-center sm:gap-0">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                className="min-w-0 flex-1 bg-transparent px-4 py-2 text-sm text-[#241A1E] placeholder:text-[#8E7F85] focus:outline-none"
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#D44D7A] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B53762] disabled:opacity-60"
              >
                {status === "loading" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Subscribe</span>
              </button>
            </div>
            {status === "error" && (
              <p className="mt-2 pl-3 text-xs font-medium text-[#B53762]">{feedback}</p>
            )}
          </form>
        )}
      </div>
    </aside>
  );
}
