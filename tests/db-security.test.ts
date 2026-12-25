import assert from "node:assert/strict";
import test from "node:test";
import {
  QuerySecurityError,
  assertNoQueryInjection,
  canTransitionOrderStatus,
  escapeRegexLiteral,
  isDownloadTokenEligible,
  parseBoundedPagination,
  pickAllowedFields,
  safeEmailSchema,
  safeIdSchema,
  safeSearchQuerySchema,
  safeSlugSchema,
  safeTagSchema,
  sanitizeTextInput,
} from "../src/lib/db/security";

test("assertNoQueryInjection blocks MongoDB operator keys and prototype pollution", () => {
  assert.doesNotThrow(() =>
    assertNoQueryInjection({ title: "Dragon", price: 10, tags: ["amigurumi"] }),
  );

  assert.throws(() => assertNoQueryInjection({ email: { $ne: "" } }), QuerySecurityError);
  assert.throws(() => assertNoQueryInjection({ $where: "this.price > 0" }), QuerySecurityError);
  assert.throws(() => assertNoQueryInjection({ nested: [{ $gt: 1 }] }), QuerySecurityError);
  assert.throws(
    () => assertNoQueryInjection(JSON.parse('{"__proto__":{"isAdmin":true}}')),
    QuerySecurityError,
  );
  assert.throws(() => assertNoQueryInjection({ constructor: {} }), QuerySecurityError);
  assert.throws(() => assertNoQueryInjection({ title: "bad\0string" }), QuerySecurityError);
});

test("pickAllowedFields enforces field allowlist against mass assignment", () => {
  const input = {
    title: "Bunny Pattern",
    priceIDR: 5,
    role: "ADMIN",
    isActive: true,
    extra: "ignored",
  };
  const safe = pickAllowedFields(input, ["title", "priceIDR"] as const);
  assert.deepEqual(safe, { title: "Bunny Pattern", priceIDR: 5 });
});

test("sanitizeTextInput and escapeRegexLiteral neutralize unsafe input", () => {
  assert.equal(sanitizeTextInput("  hello\0world\u0007  "), "helloworld");
  assert.equal(escapeRegexLiteral("a+b*(c)?[d]"), "a\\+b\\*\\(c\\)\\?\\[d\\]");
});

test("Zod schemas validate IDs, slugs, emails, search, tags, and pagination", () => {
  assert.equal(safeIdSchema.safeParse("cmxnta19v001xv1sank5amsql").success, true);
  assert.equal(safeIdSchema.safeParse("1; DROP TABLE users;--").success, false);

  assert.equal(safeSlugSchema.safeParse("winter-dragon-pattern").success, true);
  assert.equal(safeSlugSchema.safeParse("../admin").success, false);

  assert.equal(safeEmailSchema.parse("  User@Example.COM "), "user@example.com");
  assert.equal(safeSearchQuerySchema.parse("  crochet\0bear  "), "crochetbear");

  assert.equal(safeTagSchema.safeParse("Amigurumi Plush").success, true);
  assert.equal(safeTagSchema.safeParse("tag' OR 1=1--").success, false);

  assert.deepEqual(parseBoundedPagination("500", "-5", 100), { take: 100, skip: 0 });
  assert.deepEqual(parseBoundedPagination("12", "24", 100), { take: 12, skip: 24 });
});

test("Application-layer order transitions and download token eligibility", () => {
  assert.equal(canTransitionOrderStatus("pending", "paid"), true);
  assert.equal(canTransitionOrderStatus("paid", "pending"), false);
  assert.equal(canTransitionOrderStatus("refunded", "paid"), false);

  const now = new Date("2026-12-25T12:00:00Z");
  const future = new Date("2026-12-26T12:00:00Z");
  const past = new Date("2026-12-24T12:00:00Z");

  assert.equal(
    isDownloadTokenEligible({
      orderStatus: "paid",
      expiresAt: future,
      timesDownloaded: 1,
      maxDownloads: 3,
      now,
    }).allowed,
    true,
  );
  assert.equal(
    isDownloadTokenEligible({
      orderStatus: "pending",
      expiresAt: future,
      timesDownloaded: 0,
      maxDownloads: 3,
      now,
    }).allowed,
    false,
  );
  assert.equal(
    isDownloadTokenEligible({
      orderStatus: "paid",
      expiresAt: past,
      timesDownloaded: 0,
      maxDownloads: 3,
      now,
    }).allowed,
    false,
  );
  assert.equal(
    isDownloadTokenEligible({
      orderStatus: "paid",
      expiresAt: future,
      timesDownloaded: 3,
      maxDownloads: 3,
      now,
    }).allowed,
    false,
  );
});
