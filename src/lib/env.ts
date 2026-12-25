import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).optional(),
    DATABASE_URL: z.string().min(1),
    NEXTAUTH_SECRET: z.string().min(1).optional(),
    NEXTAUTH_URL: z.string().optional(),
    APP_BASE_URL: z.string().optional(),
    NEXT_PUBLIC_APP_URL: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    SMTP_URL: z.string().optional(),
    STORE_NAME: z.string().optional(),
    STORE_CONTACT_EMAIL: z.string().optional(),
    STORAGE_PROVIDER: z.enum(["local", "b2", "s3", "r2", "supabase"] as const).optional(),
    LOCAL_STORAGE_DIR: z.string().optional(),
    STORAGE_BUCKET: z.string().optional(),
    STORAGE_BASE_URL: z.string().optional(),
    STORAGE_ACCESS_KEY: z.string().optional(),
    STORAGE_SECRET_KEY: z.string().optional(),
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_BUCKET: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_ENDPOINT: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    DOWNLOAD_EXPIRY_HOURS: z.string().optional(),
    DOWNLOAD_MAX_COUNT: z.string().optional(),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    MIDTRANS_SERVER_KEY: z.string().optional(),
    MIDTRANS_CLIENT_KEY: z.string().optional(),
    MIDTRANS_IS_PRODUCTION: z.string().optional(),
    XENDIT_SECRET_KEY: z.string().optional(),
    XENDIT_API_KEY: z.string().optional(),
    XENDIT_WEBHOOK_TOKEN: z.string().optional(),
    XENDIT_WEBHOOK_SECRET: z.string().optional(),
    DUITKU_MERCHANT_CODE: z.string().optional(),
    DUITKU_API_KEY: z.string().optional(),
    DUITKU_BASE_URL: z.string().optional(),
    AUTOQRIS_WORKER_URL: z.string().optional(),
    AUTOQRIS_API_KEY: z.string().optional(),
    AUTOQRIS_STATIC_QRIS: z.string().optional(),
    AUTOQRIS_WEBHOOK_SECRET: z.string().optional(),
    AUTOQRIS_CALLBACK_URL: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production" && !data.NEXTAUTH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["NEXTAUTH_SECRET"],
        message: "NEXTAUTH_SECRET is required in production",
      });
    }
  });

type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment variables: ${parsed.error.message}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getAppBaseUrl(): string {
  return (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}
