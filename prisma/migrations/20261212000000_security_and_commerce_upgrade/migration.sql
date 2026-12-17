-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'STAFF');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('pending', 'paid', 'failed', 'refunded', 'expired');

-- AlterTable User
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User"
  ALTER COLUMN "role" TYPE "Role"
  USING (CASE WHEN UPPER("role") = 'STAFF' THEN 'STAFF'::"Role" ELSE 'ADMIN'::"Role" END);
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'ADMIN';

-- AlterTable Product
ALTER TABLE "Product"
  ADD COLUMN "fileName" TEXT,
  ADD COLUMN "fileSize" INTEGER,
  ADD COLUMN "fileMime" TEXT,
  ADD COLUMN "seoTitle" TEXT,
  ADD COLUMN "seoDescription" TEXT,
  ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "Product_isActive_deletedAt_createdAt_idx" ON "Product"("isActive", "deletedAt", "createdAt");

-- AlterTable Order
ALTER TABLE "Order"
  ADD COLUMN "accessToken" TEXT,
  ADD COLUMN "customerName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "customerEmail" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "customerPhone" TEXT,
  ADD COLUMN "expectedAmountIDR" INTEGER,
  ADD COLUMN "uniqueAmountIDR" INTEGER,
  ADD COLUMN "paidAt" TIMESTAMP(3),
  ADD COLUMN "expiresAt" TIMESTAMP(3);

UPDATE "Order"
SET
  "accessToken" = COALESCE("accessToken", md5("id" || random()::text || clock_timestamp()::text) || md5(random()::text)),
  "expectedAmountIDR" = COALESCE("expectedAmountIDR", "totalIDR");

ALTER TABLE "Order" ALTER COLUMN "accessToken" SET NOT NULL;
CREATE UNIQUE INDEX "Order_accessToken_key" ON "Order"("accessToken");

ALTER TABLE "Order" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Order"
  ALTER COLUMN "status" TYPE "OrderStatus"
  USING (
    CASE
      WHEN "status" IN ('pending', 'paid', 'failed', 'refunded', 'expired') THEN "status"::"OrderStatus"
      ELSE 'pending'::"OrderStatus"
    END
  );
ALTER TABLE "Order" ALTER COLUMN "status" SET DEFAULT 'pending';

CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");
CREATE INDEX "Order_customerEmail_idx" ON "Order"("customerEmail");
CREATE INDEX "Order_paymentGateway_createdAt_idx" ON "Order"("paymentGateway", "createdAt");

-- CreateTable OrderItem
CREATE TABLE "OrderItem" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "priceIDR" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable PaymentEvent
CREATE TABLE "PaymentEvent" (
  "id" TEXT NOT NULL,
  "gateway" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL,
  "orderId" TEXT,
  "status" TEXT NOT NULL,
  "amountIDR" INTEGER,
  "signatureValid" BOOLEAN NOT NULL DEFAULT false,
  "rawPayload" TEXT NOT NULL,
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentEvent_eventKey_key" ON "PaymentEvent"("eventKey");
CREATE INDEX "PaymentEvent_orderId_idx" ON "PaymentEvent"("orderId");
CREATE INDEX "PaymentEvent_gateway_processedAt_idx" ON "PaymentEvent"("gateway", "processedAt");

ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable DownloadToken
ALTER TABLE "DownloadToken"
  ADD COLUMN "tokenHash" TEXT,
  ADD COLUMN "lastDownloadedAt" TIMESTAMP(3);

UPDATE "DownloadToken"
SET "tokenHash" = encode(sha256(convert_to("token", 'UTF8')), 'hex')
WHERE "tokenHash" IS NULL;

ALTER TABLE "DownloadToken" ALTER COLUMN "tokenHash" SET NOT NULL;
DROP INDEX IF EXISTS "DownloadToken_token_key";
ALTER TABLE "DownloadToken" DROP COLUMN "token";
CREATE UNIQUE INDEX "DownloadToken_tokenHash_key" ON "DownloadToken"("tokenHash");
CREATE INDEX "DownloadToken_orderId_idx" ON "DownloadToken"("orderId");
CREATE INDEX "DownloadToken_productId_idx" ON "DownloadToken"("productId");

ALTER TABLE "DownloadToken" DROP CONSTRAINT "DownloadToken_productId_fkey";
ALTER TABLE "DownloadToken" ADD CONSTRAINT "DownloadToken_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable AdminAuditLog
CREATE TABLE "AdminAuditLog" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT,
  "details" TEXT,
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminAuditLog_userId_createdAt_idx" ON "AdminAuditLog"("userId", "createdAt");
CREATE INDEX "AdminAuditLog_targetType_targetId_idx" ON "AdminAuditLog"("targetType", "targetId");

ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
