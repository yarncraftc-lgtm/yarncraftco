import { z } from "zod";

export const checkoutSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Please enter a valid email address"),
  phone: z.string().trim().optional(),
});

export type CheckoutValues = z.infer<typeof checkoutSchema>;

export type CheckoutLineItem = {
  productId: string;
  title: string;
  unitPriceIDR: number;
  quantity: number;
};

export type ManualPaymentAction = {
  type: "manual";
  instructions?: string;
  qrImageUrl?: string | null;
};

export type RedirectPaymentAction = {
  type: "redirect";
  url: string;
};

export type AutoQrisPaymentAction = {
  type: "auto_qris";
  qrString: string;
  orderReference: string;
  amounts: {
    original: string;
    unique: string;
    combined: string;
  };
  instructions?: string;
};

export type PaymentAction = ManualPaymentAction | RedirectPaymentAction | AutoQrisPaymentAction;

export type CheckoutResponse = {
  orderId: string;
  orderNumber: string;
  accessToken: string;
  successUrl: string;
  paymentGateway: string;
  paymentAction?: PaymentAction;
};
