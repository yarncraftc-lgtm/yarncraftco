-- Performance indexes and concurrency unique constraints

CREATE INDEX IF NOT EXISTS "Product_deletedAt_createdAt_idx" ON "Product"("deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_createdAt_idx" ON "Order"("createdAt");
CREATE INDEX IF NOT EXISTS "Settings_createdAt_idx" ON "Settings"("createdAt");

-- Deduplicate any pre-existing duplicate (productId, userId) reviews before adding unique constraint
DELETE FROM "Review" a
USING "Review" b
WHERE a."id" < b."id"
  AND a."productId" = b."productId"
  AND a."userId" IS NOT NULL
  AND a."userId" = b."userId";

CREATE UNIQUE INDEX IF NOT EXISTS "Review_productId_userId_key" ON "Review"("productId", "userId");

-- Deduplicate any pre-existing duplicate (orderId, productId) download tokens before adding unique constraint
DELETE FROM "DownloadToken" a
USING "DownloadToken" b
WHERE a."id" < b."id"
  AND a."orderId" = b."orderId"
  AND a."productId" = b."productId";

CREATE UNIQUE INDEX IF NOT EXISTS "DownloadToken_orderId_productId_key" ON "DownloadToken"("orderId", "productId");
