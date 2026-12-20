"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";

export function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("order");
  const [orderNumber, setOrderNumber] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          topic,
          orderNumber: orderNumber.trim() || undefined,
          message,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Unable to send your message right now.");
      }
      setSuccessMessage(
        data.message || "Thank you! We received your message and will reply within 24–48 hours.",
      );
      setName("");
      setEmail("");
      setOrderNumber("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  if (successMessage) {
    return (
      <div className="rounded-2xl border border-[#D8E8DD] bg-[#F3FAF5] p-6 text-center">
        <CheckCircle2 className="mx-auto h-9 w-9 text-[#15803D]" />
        <h3 className="mt-3 font-serif text-lg font-semibold text-[#1F1D1B]">Message Sent</h3>
        <p className="mt-1.5 text-sm text-[#374151]">{successMessage}</p>
        <button
          type="button"
          onClick={() => setSuccessMessage(null)}
          className="mt-4 rounded-full border border-[#1F1D1B] bg-white px-4 py-1.5 text-xs font-semibold text-[#1F1D1B] transition-colors hover:bg-[#F7F5F2]"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-[#EAEAEA] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="contact-name" className="block text-xs font-semibold text-[#1F1D1B]">
            Your Name *
          </label>
          <input
            id="contact-name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Doe"
            className="w-full rounded-lg border border-[#D4CFC9] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#1F1D1B] focus:border-[#3D6B59] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="contact-email" className="block text-xs font-semibold text-[#1F1D1B]">
            Email Address *
          </label>
          <input
            id="contact-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-[#D4CFC9] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#1F1D1B] focus:border-[#3D6B59] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="contact-topic" className="block text-xs font-semibold text-[#1F1D1B]">
            Topic
          </label>
          <select
            id="contact-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full rounded-lg border border-[#D4CFC9] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#1F1D1B] focus:border-[#3D6B59] focus:bg-white focus:outline-none"
          >
            <option value="order">Order &amp; Download Support</option>
            <option value="pattern">Crochet Pattern Question</option>
            <option value="dmca">Copyright / DMCA Inquiry</option>
            <option value="partnership">Partnership / Collaboration</option>
            <option value="general">General Inquiry</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="contact-order" className="block text-xs font-semibold text-[#1F1D1B]">
            Order Number (optional)
          </label>
          <input
            id="contact-order"
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="INV-2026..."
            className="w-full rounded-lg border border-[#D4CFC9] bg-[#FAF9F7] px-3.5 py-2 text-sm text-[#1F1D1B] focus:border-[#3D6B59] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="contact-message" className="block text-xs font-semibold text-[#1F1D1B]">
          Message *
        </label>
        <textarea
          id="contact-message"
          required
          minLength={10}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us how we can help with your pattern, order, or question..."
          className="w-full rounded-lg border border-[#D4CFC9] bg-[#FAF9F7] px-3.5 py-2.5 text-sm text-[#1F1D1B] focus:border-[#3D6B59] focus:bg-white focus:outline-none"
        />
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center gap-2 rounded-full bg-[#3D6B59] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2E5445] disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Sending...</span>
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            <span>Send Message</span>
          </>
        )}
      </button>
    </form>
  );
}
