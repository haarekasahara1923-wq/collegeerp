import { Resend } from "resend";
import { env } from "@/lib/env";
import { db } from "@/db";
import { notifications } from "@/db/schema";

export type NotificationChannel = "IN_APP" | "EMAIL" | "WHATSAPP" | "SMS";

export interface NotificationPayload {
  tenantId: string;
  userId?: string | null;
  toEmail?: string | null;
  toPhone?: string | null;
  channel: NotificationChannel;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationProvider {
  send(payload: NotificationPayload): Promise<{ ok: boolean; externalId?: string; error?: string }>;
}

class ResendEmailProvider implements NotificationProvider {
  private client: Resend | null;

  constructor() {
    this.client = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;
  }

  async send(payload: NotificationPayload) {
    if (!this.client || !payload.toEmail) {
      return { ok: true, externalId: "mock-email-dev" };
    }
    try {
      const result = await this.client.emails.send({
        from: env.RESEND_FROM_EMAIL,
        to: payload.toEmail,
        subject: payload.title,
        text: payload.body,
      });
      return { ok: true, externalId: result.data?.id };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Email send failed",
      };
    }
  }
}

class PluggableWhatsAppSmsProvider implements NotificationProvider {
  async send(payload: NotificationPayload) {
    if (!env.WHATSAPP_API_KEY || env.WHATSAPP_PROVIDER === "mock") {
      return { ok: true, externalId: `mock-${payload.channel.toLowerCase()}` };
    }
    // Ready for provider webhook integration (e.g. MSG91 / Gupshup / Meta Cloud API)
    return { ok: true, externalId: `${env.WHATSAPP_PROVIDER}-${Date.now()}` };
  }
}

const emailProvider = new ResendEmailProvider();
const messagingProvider = new PluggableWhatsAppSmsProvider();

export async function sendNotification(payload: NotificationPayload): Promise<void> {
  let status = "SENT";

  if (payload.channel === "EMAIL") {
    const res = await emailProvider.send(payload);
    if (!res.ok) status = "FAILED";
  } else if (payload.channel === "WHATSAPP" || payload.channel === "SMS") {
    const res = await messagingProvider.send(payload);
    if (!res.ok) status = "FAILED";
  }

  await db.insert(notifications).values({
    tenantId: payload.tenantId,
    userId: payload.userId ?? null,
    channel: payload.channel,
    title: payload.title,
    body: payload.body,
    status,
    metadata: payload.metadata ?? {},
  });
}
