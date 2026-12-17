import { after, NextResponse } from "next/server";
import { z } from "zod";
import { addMinutes } from "date-fns";
import { prisma } from "@/lib/prisma";
import { deserializeProduct } from "@/lib/serializers";
import { getCachedSettings } from "@/lib/settings-cache";
import { getEffectivePrice } from "@/lib/pricing";
import { getServerAuthSession } from "@/lib/auth";
import { generateOrderNumber } from "@/lib/orders";
import { generateOpaqueToken } from "@/lib/tokens";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getAppBaseUrl } from "@/lib/env";
import { createDuitkuInvoice } from "@/lib/duitku";
import { generateAutoQrisInvoice } from "@/lib/auto-qris";
import {
  createMidtransSnapTransaction,
  createPolarCheckoutSession,
  createStripeCheckoutSession,
  createXenditInvoice,
} from "@/lib/gateways";

const cartItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).default(1),
});

const checkoutSchema = z
  .object({
    productId: z.string().min(1).optional(),
    items: z.array(cartItemSchema).min(1).max(50).optional(),
    customer: z.object({
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().email().max(180),
      phone: z.string().trim().max(30).optional(),
    }),
  })
  .refine((val) => Boolean(val.productId) || Boolean(val.items && val.items.length > 0), {
    message: "At least one product is required",
  });

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`checkout:${ip}`, { limit: 15, windowMs: 60 * 1000 });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many checkout requests. Please try again in a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const json = await request.json().catch(() => undefined);
  const parsed = checkoutSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { customer } = parsed.data;
  const requestedMap = new Map<string, number>();

  if (parsed.data.items && parsed.data.items.length > 0) {
    for (const entry of parsed.data.items) {
      requestedMap.set(entry.productId, (requestedMap.get(entry.productId) ?? 0) + entry.quantity);
    }
  } else if (parsed.data.productId) {
    requestedMap.set(parsed.data.productId, 1);
  }

  const productIds = Array.from(requestedMap.keys());
  const [productRecords, settings, session] = await Promise.all([
    prisma.product.findMany({
      where: {
        id: { in: productIds },
        isActive: true,
        deletedAt: null,
      },
    }),
    getCachedSettings(),
    getServerAuthSession().catch(() => null),
  ]);

  if (productRecords.length !== productIds.length) {
    return NextResponse.json({ error: "One or more products were not found" }, { status: 404 });
  }

  if (!settings) {
    return NextResponse.json({ error: "Store not configured" }, { status: 500 });
  }

  const shopSale = {
    enabled: settings.shopSaleEnabled,
    percent: settings.shopSalePercent,
    label: settings.shopSaleLabel,
    endsAt: settings.shopSaleEndsAt,
  };

  const productsById = new Map(
    productRecords.map((record) => [record.id, deserializeProduct(record)]),
  );

  const lineItems = productIds.map((id) => {
    const product = productsById.get(id)!;
    const quantity = requestedMap.get(id) ?? 1;
    const { effectivePriceIDR } = getEffectivePrice(product, shopSale);
    return {
      productId: product.id,
      title: product.title,
      priceIDR: effectivePriceIDR,
      quantity,
    };
  });

  const totalIDR = lineItems.reduce((sum, item) => sum + item.priceIDR * item.quantity, 0);
  const summaryTitle =
    lineItems.length === 1
      ? lineItems[0].title
      : `${lineItems[0].title} (+${lineItems.length - 1} more)`;

  const paymentConfig = settings.payment as Record<string, unknown>;
  const paymentGateway = String(paymentConfig.activeGateway ?? "manual-qris");
  const orderNumber = generateOrderNumber();
  const accessToken = generateOpaqueToken(32);
  const baseAppUrl = getAppBaseUrl();
  const successUrl = `${baseAppUrl}/success?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(accessToken)}`;

  const order = await prisma.order.create({
    data: {
      orderNumber,
      accessToken,
      userId: session?.user?.id ?? null,
      items: JSON.stringify(lineItems),
      customer: JSON.stringify(customer),
      customerName: customer.name,
      customerEmail: customer.email.toLowerCase(),
      customerPhone: customer.phone || null,
      totalIDR,
      expectedAmountIDR: totalIDR,
      currency: "USD",
      status: "pending",
      paymentGateway,
      expiresAt: addMinutes(new Date(), 60),
      orderItems: {
        create: lineItems.map((item) => ({
          productId: item.productId,
          title: item.title,
          priceIDR: item.priceIDR,
          quantity: item.quantity,
        })),
      },
    },
  });

  after(async () => {
    await prisma.analyticsEvent
      .createMany({
        data: lineItems.map((item) => ({
          productId: item.productId,
          eventType: "checkout",
        })),
      })
      .catch(() => undefined);
  });

  try {
    switch (paymentGateway) {
      case "manual-qris": {
        const manualConfig = (paymentConfig.manual as Record<string, unknown>) ?? {};
        const instructions =
          typeof manualConfig.instructions === "string"
            ? manualConfig.instructions
            : "Please complete your QRIS payment and send your payment proof to our support email.";
        const qrImageUrl = typeof manualConfig.qrImageUrl === "string" ? manualConfig.qrImageUrl : null;

        return NextResponse.json({
          orderId: order.id,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          successUrl,
          paymentGateway,
          paymentAction: {
            type: "manual",
            instructions,
            qrImageUrl,
          },
        });
      }

      case "duitku": {
        const duitkuConfig = (paymentConfig.duitku as Record<string, unknown>) ?? {};
        const merchantCode = String(duitkuConfig.merchantCode ?? process.env.DUITKU_MERCHANT_CODE ?? "");
        const apiKey = String(duitkuConfig.apiKey ?? process.env.DUITKU_API_KEY ?? "");
        const baseUrl = typeof duitkuConfig.baseUrl === "string" ? duitkuConfig.baseUrl : undefined;
        const paymentMethod =
          typeof duitkuConfig.paymentMethod === "string" ? duitkuConfig.paymentMethod : undefined;
        const callbackUrl =
          typeof duitkuConfig.callbackUrl === "string" && duitkuConfig.callbackUrl.trim()
            ? duitkuConfig.callbackUrl
            : `${baseAppUrl}/api/webhooks/duitku`;
        const returnUrl =
          typeof duitkuConfig.returnUrl === "string" && duitkuConfig.returnUrl.trim()
            ? duitkuConfig.returnUrl
            : successUrl;
        const productDetails =
          typeof duitkuConfig.productDetails === "string" ? duitkuConfig.productDetails : undefined;

        const invoice = await createDuitkuInvoice({
          config: {
            merchantCode,
            apiKey,
            baseUrl,
            paymentMethod,
            callbackUrl,
            returnUrl,
            productDetails: productDetails ?? summaryTitle,
            expiryPeriod:
              typeof duitkuConfig.expiryPeriod === "number"
                ? Number(duitkuConfig.expiryPeriod)
                : undefined,
          },
          orderId: order.orderNumber,
          amount: order.totalIDR,
          customer,
          items: lineItems.map((item) => ({
            name: item.title,
            price: item.priceIDR,
            quantity: item.quantity,
          })),
        });

        await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentRef: invoice.reference,
            invoiceUrl: invoice.paymentUrl,
          },
        });

        return NextResponse.json({
          orderId: order.id,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          successUrl,
          paymentGateway,
          paymentAction: {
            type: "redirect",
            url: invoice.paymentUrl,
          },
        });
      }

      case "auto-qris": {
        const autoQrisConfig = (paymentConfig.autoQris as Record<string, unknown>) ?? {};
        const invoice = await generateAutoQrisInvoice({
          config: {
            workerUrl: typeof autoQrisConfig.workerUrl === "string" ? autoQrisConfig.workerUrl : undefined,
            apiKey: typeof autoQrisConfig.apiKey === "string" ? autoQrisConfig.apiKey : undefined,
            staticQris: typeof autoQrisConfig.staticQris === "string" ? autoQrisConfig.staticQris : undefined,
            callbackUrl:
              typeof autoQrisConfig.callbackUrl === "string" ? autoQrisConfig.callbackUrl : undefined,
            productDetails:
              typeof autoQrisConfig.productDetails === "string"
                ? autoQrisConfig.productDetails
                : summaryTitle,
            expiryPeriod:
              typeof autoQrisConfig.expiryPeriod === "number"
                ? autoQrisConfig.expiryPeriod
                : typeof autoQrisConfig.expiryPeriod === "string"
                  ? Number(autoQrisConfig.expiryPeriod)
                  : undefined,
          },
          orderNumber: order.orderNumber,
          amount: order.totalIDR,
        });

        const combinedNum = Math.round(Number(invoice.combinedAmount));
        const uniqueNum = Math.round(Number(invoice.uniqueAmount));

        await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentRef: invoice.orderReference,
            expectedAmountIDR: Number.isFinite(combinedNum) && combinedNum > 0 ? combinedNum : order.totalIDR,
            uniqueAmountIDR: Number.isFinite(uniqueNum) ? uniqueNum : 0,
            invoiceUrl: JSON.stringify({
              combinedAmount: invoice.combinedAmount,
              uniqueAmount: invoice.uniqueAmount,
              originalAmount: invoice.originalAmount,
            }),
          },
        });

        return NextResponse.json({
          orderId: order.id,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          successUrl,
          paymentGateway,
          paymentAction: {
            type: "auto_qris",
            qrString: invoice.dynamicQris,
            orderReference: invoice.orderReference,
            amounts: {
              original: invoice.originalAmount,
              unique: invoice.uniqueAmount,
              combined: invoice.combinedAmount,
            },
            instructions: invoice.instructions?.customer ?? undefined,
          },
        });
      }

      case "polar": {
        const polarConfig = (paymentConfig.polar as Record<string, unknown>) ?? {};
        const polarAccessToken =
          (typeof polarConfig.accessToken === "string" && polarConfig.accessToken) ||
          (typeof paymentConfig.polarAccessToken === "string" && paymentConfig.polarAccessToken) ||
          process.env.POLAR_ACCESS_TOKEN ||
          "";
        const polarProductId =
          (typeof polarConfig.productId === "string" && polarConfig.productId) ||
          process.env.POLAR_PRODUCT_ID ||
          "";
        const isSandbox =
          paymentConfig.testMode === true || process.env.POLAR_ENVIRONMENT === "sandbox";
        const currency =
          (typeof polarConfig.currency === "string" && polarConfig.currency) ||
          process.env.POLAR_CURRENCY ||
          "usd";
        const rawRate = polarConfig.idrPerUsd ?? process.env.POLAR_IDR_PER_USD;
        const idrPerUsd = Number(rawRate) > 0 ? Number(rawRate) : 16000;

        const polarCheckout = await createPolarCheckoutSession({
          accessToken: polarAccessToken,
          productId: polarProductId,
          isSandbox,
          orderNumber: order.orderNumber,
          orderAccessToken: order.accessToken,
          amountIDR: totalIDR,
          currency,
          idrPerUsd,
          customer: { name: customer.name, email: customer.email },
          appBaseUrl: baseAppUrl,
        });

        await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentRef: polarCheckout.checkoutId || order.orderNumber,
            invoiceUrl: polarCheckout.paymentUrl,
          },
        });

        return NextResponse.json({
          orderId: order.id,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          successUrl,
          paymentGateway,
          paymentAction: {
            type: "redirect",
            url: polarCheckout.paymentUrl,
          },
        });
      }

      case "stripe": {
        const secretKey =
          (typeof paymentConfig.stripeKey === "string" && paymentConfig.stripeKey) ||
          (typeof paymentConfig.stripeSecretKey === "string" && paymentConfig.stripeSecretKey) ||
          process.env.STRIPE_SECRET_KEY ||
          "";

        const session = await createStripeCheckoutSession({
          secretKey,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          items: lineItems.map((item) => ({
            name: item.title,
            priceIDR: item.priceIDR,
            quantity: item.quantity,
          })),
          customerEmail: customer.email,
          appBaseUrl: baseAppUrl,
        });

        await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentRef: session.paymentRef,
            invoiceUrl: session.paymentUrl,
          },
        });

        return NextResponse.json({
          orderId: order.id,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          successUrl,
          paymentGateway,
          paymentAction: {
            type: "redirect",
            url: session.paymentUrl,
          },
        });
      }

      case "midtrans": {
        const serverKey =
          (typeof paymentConfig.midtransServerKey === "string" && paymentConfig.midtransServerKey) ||
          process.env.MIDTRANS_SERVER_KEY ||
          "";
        const isProduction =
          paymentConfig.testMode === false || process.env.MIDTRANS_IS_PRODUCTION === "true";

        const snap = await createMidtransSnapTransaction({
          serverKey,
          isProduction,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          amountIDR: totalIDR,
          items: lineItems.map((item) => ({
            name: item.title,
            priceIDR: item.priceIDR,
            quantity: item.quantity,
          })),
          customer,
          appBaseUrl: baseAppUrl,
        });

        await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentRef: snap.token || order.orderNumber,
            invoiceUrl: snap.paymentUrl,
          },
        });

        return NextResponse.json({
          orderId: order.id,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          successUrl,
          paymentGateway,
          paymentAction: {
            type: "redirect",
            url: snap.paymentUrl,
          },
        });
      }

      case "xendit": {
        const secretKey =
          (typeof paymentConfig.xenditApiKey === "string" && paymentConfig.xenditApiKey) ||
          (typeof paymentConfig.xenditSecretKey === "string" && paymentConfig.xenditSecretKey) ||
          process.env.XENDIT_SECRET_KEY ||
          process.env.XENDIT_API_KEY ||
          "";

        const invoice = await createXenditInvoice({
          secretKey,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          amountIDR: totalIDR,
          description: summaryTitle,
          customer,
          appBaseUrl: baseAppUrl,
        });

        await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentRef: invoice.invoiceId,
            invoiceUrl: invoice.paymentUrl,
          },
        });

        return NextResponse.json({
          orderId: order.id,
          orderNumber: order.orderNumber,
          accessToken: order.accessToken,
          successUrl,
          paymentGateway,
          paymentAction: {
            type: "redirect",
            url: invoice.paymentUrl,
          },
        });
      }

      default: {
        await prisma.order.update({
          where: { id: order.id },
          data: { status: "failed" },
        });
        return NextResponse.json(
          { error: `Unsupported payment gateway: ${paymentGateway}` },
          { status: 400 },
        );
      }
    }
  } catch (error) {
    await prisma.order
      .update({
        where: { id: order.id },
        data: { status: "failed" },
      })
      .catch(() => undefined);

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to initialize payment",
      },
      { status: 502 },
    );
  }
}
