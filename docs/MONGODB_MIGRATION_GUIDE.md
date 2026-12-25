# Neon PostgreSQL → MongoDB Atlas Migration & Security Guide

## 1. What Was Backed Up

A full structured backup of all 16 Neon PostgreSQL tables has been saved to `backups/` (gitignored so no PII or secrets are committed):

- **Archive:** `backups/neon-full-data-2026-12-25T16-14-14.json.gz` (145.7 KB gzipped / 733.2 KB raw)
- **Manifest:** `backups/neon-full-data-2026-12-25T16-14-14.manifest.json`
- **SHA-256:** `34525de8e0a584372bbe4dddd3c76d6c2d9c4615f762ec242cf4b6145e225fbf`

### Table Counts Backed Up
- `users`: 2
- `products`: 71
- `reviews`: 6
- `orders`: 24
- `orderItems`: 24
- `downloadTokens`: 1
- `settings`: 1
- `analyticsEvents`: 799
- `adminAuditLogs`: 722
- `blogPosts`: 7
- `mediaAssets` (metadata): 499
- `digitalFiles` (metadata): 67

> **Important Binary Storage Note:** Your Neon database contains **166.97 MB** of `MediaAsset` blobs (437 rows) and **130.29 MB** of `DigitalFile` PDFs (67 rows) — **297.26 MB total**. MongoDB Atlas free tier (M0) has a **512 MB limit** and a **16 MB hard cap per document**. Keep media images and downloadable PDFs in **Backblaze B2** (`sewvelvet-pins`) rather than bloating MongoDB documents. To also export raw binary blobs locally to disk:
> ```bash
> npm run db:backup:neon:full
> ```

---

## 2. Layered Security & Zero Database-Side Decision Making

All database access now follows a strict layered model:

1. **Input Validation & Injection Guard Layer (`src/lib/db/security.ts`)**
   - Recursively rejects MongoDB/NoSQL operator keys (`$gt`, `$ne`, `$where`, `$regex`, etc.) and prototype pollution keys (`__proto__`, `constructor`, `prototype`).
   - Strips null bytes and unsafe control characters.
   - Provides strict Zod schemas (`safeIdSchema`, `safeSlugSchema`, `safeEmailSchema`, `safeSearchQuerySchema`, `safeTagSchema`, `parseBoundedPagination`).
   - Provides `escapeRegexLiteral` and `pickAllowedFields` (mass-assignment protection).
2. **Application-Layer Decision Logic**
   - All **3 raw SQL queries** have been removed:
     - `src/app/api/admin/customers/route.ts` — replaced PostgreSQL CTE `$queryRaw` with pure Prisma `findMany` + TypeScript grouping/sorting.
     - `src/lib/metrics.ts` — replaced both `$queryRaw` queries with pure Prisma queries + TypeScript aggregation.
   - Order transitions (`canTransitionOrderStatus`), download token eligibility (`isDownloadTokenEligible`), and nullable `Review` `(productId, userId)` uniqueness are enforced in TypeScript — zero DB triggers, stored procedures, or raw commands.
3. **Hardened API Route**
   - `src/app/api/products/route.ts` validates search query, tag filter, and bounded pagination via `src/lib/db/security.ts`.

---

## 3. Schemas Staged

- `prisma/schema.postgresql.prisma` — preserved backup copy of your original Neon PostgreSQL schema.
- `prisma/schema.mongodb.prisma` — MongoDB Atlas schema preserving exact string IDs (`@id @map("_id")`), so all existing IDs, foreign keys, and `/api/media/<id>` URLs migrate 1:1.

---

## 4. Steps to Complete the Switch to MongoDB Atlas

Once you have your MongoDB Atlas connection string (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/yarncraftco?retryWrites=true&w=majority`):

1. **Verify the backup archive (no writes):**
   ```bash
   npm run db:migrate:mongo:dry
   ```
2. **Activate the MongoDB schema and regenerate Prisma Client:**
   ```bash
   cp prisma/schema.mongodb.prisma prisma/schema.prisma
   npx prisma generate
   ```
3. **Update `DATABASE_URL` in `.env` (and in Vercel Environment Variables)** to your MongoDB Atlas `mongodb+srv://...` URI.
4. **Create indexes on Atlas:**
   ```bash
   npx prisma db push
   ```
5. **Import all Neon data into MongoDB Atlas:**
   ```bash
   npm run db:migrate:mongo
   ```
6. **Verify:**
   ```bash
   npm run build
   ```
