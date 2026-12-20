import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { razorpayEvents, razorpayOrders } from "@/db/schema";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const eventId = req.headers.get("x-razorpay-event-id") ?? `evt_${Date.now()}`;

  if (process.env.RAZORPAY_WEBHOOK_SECRET) {
    const valid = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!valid) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }
  }

  const payload = JSON.parse(rawBody) as {
    event?: string;
    payload?: { payment?: { entity?: { order_id?: string; id?: string } } };
  };

  // Idempotency check
  const existing = await db
    .select({ id: razorpayEvents.id })
    .from(razorpayEvents)
    .where(eq(razorpayEvents.razorpayEventId, eventId))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json({ status: "already_processed" });
  }

  await db.insert(razorpayEvents).values({
    razorpayEventId: eventId,
    eventType: payload.event ?? "unknown",
    payload: payload as Record<string, unknown>,
  });

  if (payload.event === "payment.captured") {
    const orderId = payload.payload?.payment?.entity?.order_id;
    if (orderId) {
      await db
        .update(razorpayOrders)
        .set({ status: "PAID", updatedAt: new Date() })
        .where(eq(razorpayOrders.razorpayOrderId, orderId));
    }
  }

  return NextResponse.json({ status: "processed" });
}
