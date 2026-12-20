import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { feeDemands, razorpayOrders } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { getRazorpayClient } from "@/lib/razorpay";

const orderSchema = z.object({
  demandId: z.string().uuid(),
  amountPaise: z.number().int().min(100),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = orderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const [demand] = await db
    .select()
    .from(feeDemands)
    .where(
      and(
        eq(feeDemands.id, parsed.data.demandId),
        eq(feeDemands.tenantId, ctx.tenantId)
      )
    )
    .limit(1);

  if (!demand) {
    return NextResponse.json({ error: "Demand not found" }, { status: 404 });
  }

  const rzp = getRazorpayClient();
  let rzpOrderId = `order_mock_${Date.now()}`;

  if (rzp) {
    const order = await rzp.orders.create({
      amount: parsed.data.amountPaise,
      currency: "INR",
      receipt: `d_${demand.id.slice(0, 12)}`,
      notes: {
        tenantId: ctx.tenantId,
        demandId: demand.id,
        studentId: demand.studentId,
      },
    });
    rzpOrderId = order.id;
  }

  const [saved] = await db
    .insert(razorpayOrders)
    .values({
      tenantId: ctx.tenantId,
      demandId: demand.id,
      studentId: demand.studentId,
      razorpayOrderId: rzpOrderId,
      amountPaise: parsed.data.amountPaise,
      currency: "INR",
      status: "CREATED",
      createdBy: ctx.userId,
    })
    .returning();

  return NextResponse.json({ order: saved });
}
