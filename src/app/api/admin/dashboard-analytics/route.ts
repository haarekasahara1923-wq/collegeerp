import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { feeDemands, feePayments } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";

export async function GET() {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [payments, demands] = await Promise.all([
    db
      .select({
        amountPaise: feePayments.amountPaise,
        status: feePayments.status,
        paidAt: feePayments.paidAt,
      })
      .from(feePayments)
      .where(and(eq(feePayments.tenantId, ctx.tenantId), isNull(feePayments.deletedAt))),
    db
      .select({
        totalAmountPaise: feeDemands.totalAmountPaise,
        concessionPaise: feeDemands.concessionPaise,
        paidAmountPaise: feeDemands.paidAmountPaise,
      })
      .from(feeDemands)
      .where(and(eq(feeDemands.tenantId, ctx.tenantId), isNull(feeDemands.deletedAt))),
  ]);

  const todayStr = new Date().toISOString().slice(0, 10);

  let feeCollectionTillDatePaise = 0;
  let todaysFeeCollectionPaise = 0;

  for (const p of payments) {
    if (p.status !== "CAPTURED") continue;
    feeCollectionTillDatePaise += p.amountPaise;
    if (new Date(p.paidAt).toISOString().slice(0, 10) === todayStr) {
      todaysFeeCollectionPaise += p.amountPaise;
    }
  }

  let remainingFeeBalancePaise = 0;
  for (const d of demands) {
    const net = Math.max(0, d.totalAmountPaise - d.concessionPaise);
    remainingFeeBalancePaise += Math.max(0, net - d.paidAmountPaise);
  }

  return NextResponse.json({
    feeCollectionTillDatePaise,
    todaysFeeCollectionPaise,
    remainingFeeBalancePaise,
  });
}
