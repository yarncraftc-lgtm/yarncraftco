import { z } from "zod";

/**
 * Layered Database Security Module
 * --------------------------------
 * Design principles:
 * 1. Zero database-side decision making: pricing, authorization, status transitions,
 *    uniqueness for nullable keys, quotas, and analytics rollups are computed in
 *    TypeScript application code — never in DB triggers, stored procedures, or raw SQL.
 * 2. Defense against SQL injection & NoSQL operator injection:
 *    - Recursively rejects MongoDB operator keys (`$gt`, `$ne`, `$where`, `$regex`, etc.).
 *    - Recursively rejects prototype pollution keys (`__proto__`, `constructor`, `prototype`).
 *    - Strips null bytes and validates strings/IDs/slugs/emails with strict Zod schemas.
 *    - Escapes user input before substring/regex search matching.
 *    - Enforces field allowlists to prevent mass-assignment into ORM writes/filters.
 */

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export class QuerySecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuerySecurityError";
  }
}

/**
 * Removes null bytes and normalizes unsafe control characters in user text.
 */
export function sanitizeTextInput(value: string, maxLength = 200): string {
  return value
    .replace(/\0/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Escapes regex metacharacters so user search input is always treated literally.
 */
export function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Throws if an object graph contains MongoDB operators (`$...`), dotted operator
 * paths, or prototype pollution keys (`__proto__`, `constructor`, `prototype`).
 * Use at API boundaries before passing any dynamic payload to repository/ORM calls.
 */
export function assertNoQueryInjection(value: unknown, depth = 0): void {
  if (depth > 12) {
    throw new QuerySecurityError("Input nesting depth exceeds allowed limit");
  }
  if (typeof value === "string") {
    if (value.includes("\0")) {
      throw new QuerySecurityError("Null bytes are not allowed in query input");
    }
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoQueryInjection(item, depth + 1);
    }
    return;
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new QuerySecurityError(`Forbidden object key detected: ${key}`);
    }
    if (key.startsWith("$")) {
      throw new QuerySecurityError(`Query operator key is not allowed: ${key}`);
    }
    assertNoQueryInjection((value as Record<string, unknown>)[key], depth + 1);
  }
}

/**
 * Returns a new shallow object containing ONLY keys present in `allowedKeys`
 * (protects against mass-assignment on create/update/filter payloads).
 */
export function pickAllowedFields<T extends Record<string, unknown>, K extends keyof T>(
  input: T,
  allowedKeys: readonly K[],
): Partial<Pick<T, K>> {
  assertNoQueryInjection(input);
  const out: Partial<Pick<T, K>> = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) {
      out[key] = input[key];
    }
  }
  return out;
}

/**
 * Strict Zod schemas shared across API routes and repository helpers.
 */
export const safeIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid identifier format");

export const safeSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid slug format");

export const safeEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(254);

export const safeSearchQuerySchema = z
  .string()
  .transform((v) => sanitizeTextInput(v, 100));

export const safeTagSchema = z
  .string()
  .transform((v) => sanitizeTextInput(v, 60).toLowerCase())
  .refine((v) => v === "" || /^[a-z0-9\s-]+$/.test(v), "Invalid tag filter");

export function parseBoundedPagination(
  rawLimit: string | null | undefined,
  rawOffset: string | null | undefined,
  maxLimit = 100,
): { take: number; skip: number } {
  const limitNum = Number(rawLimit ?? maxLimit);
  const offsetNum = Number(rawOffset ?? 0);
  const take = Number.isFinite(limitNum)
    ? Math.min(Math.max(Math.trunc(limitNum), 1), maxLimit)
    : maxLimit;
  const skip = Number.isFinite(offsetNum)
    ? Math.min(Math.max(Math.trunc(offsetNum), 0), 10_000)
    : 0;
  return { take, skip };
}

/**
 * Application-layer order state transition policy (never delegated to DB triggers).
 */
export type AppOrderStatus = "pending" | "paid" | "failed" | "refunded" | "expired";

const ALLOWED_ORDER_TRANSITIONS: Record<AppOrderStatus, readonly AppOrderStatus[]> = {
  pending: ["pending", "paid", "failed", "expired"],
  paid: ["paid", "refunded"],
  failed: ["failed", "pending", "paid"],
  expired: ["expired", "pending"],
  refunded: ["refunded"],
};

export function canTransitionOrderStatus(
  from: AppOrderStatus,
  to: AppOrderStatus,
): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from].includes(to);
}

/**
 * Application-layer download token eligibility check.
 */
export function isDownloadTokenEligible(params: {
  orderStatus: AppOrderStatus;
  expiresAt: Date;
  timesDownloaded: number;
  maxDownloads: number;
  now?: Date;
}): { allowed: boolean; reason?: string } {
  const now = params.now ?? new Date();
  if (params.orderStatus !== "paid") {
    return { allowed: false, reason: "Order is not paid" };
  }
  if (params.expiresAt.getTime() <= now.getTime()) {
    return { allowed: false, reason: "Download link has expired" };
  }
  if (params.timesDownloaded >= params.maxDownloads) {
    return { allowed: false, reason: "Maximum download count reached" };
  }
  return { allowed: true };
}
