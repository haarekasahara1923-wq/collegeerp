import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().default(""),
  AUTH_SECRET: z.string().default("dev-insecure-auth-secret-change-in-prod"),
  NEXTAUTH_URL: z.string().default("http://localhost:3000"),
  DOOPER_ADMIN_PATH: z.string().default("/_d/super-secret-dooper-9x7k2m"),
  DOOPER_ADMIN_EMAIL: z.string().default("dooper@collegeos.in"),
  DOOPER_ADMIN_PASSWORD_HASH: z.string().default(""),
  DOOPER_ADMIN_ALLOWED_IPS: z.string().default(""),
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  NEXT_PUBLIC_ROOT_DOMAIN: z.string().default("collegeos.in"),
  ENCRYPTION_KEY: z
    .string()
    .default("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(""),
  RESEND_API_KEY: z.string().default(""),
  RESEND_FROM_EMAIL: z.string().default("noreply@collegeos.in"),
  WHATSAPP_PROVIDER: z.string().default("mock"),
  WHATSAPP_API_KEY: z.string().default(""),
  WHATSAPP_SENDER_ID: z.string().default(""),
  CRON_SECRET: z.string().default(""),
});

export const env = envSchema.parse(process.env);

export function requireEnv(key: keyof z.infer<typeof envSchema>): string {
  const value = env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}
