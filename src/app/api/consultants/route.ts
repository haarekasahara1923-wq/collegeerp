import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  commissionLedgerEntries,
  commissionPayoutBatches,
  commissionPlans,
  consultants,
  programs,
  students,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { encryptSensitive, maskBankAccount } from "@/lib/crypto";
import { calculateCommission, calculateClawbackPaise } from "@/lib/engines/commission";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("consultants", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [consultantList, planList, ledgerList, batchList, studentList, progList] = await Promise.all([
    db
      .select()
      .from(consultants)
      .where(and(eq(consultants.tenantId, ctx.tenantId), isNull(consultants.deletedAt)))
      .orderBy(desc(consultants.createdAt)),
    db
      .select()
      .from(commissionPlans)
      .where(and(eq(commissionPlans.tenantId, ctx.tenantId), isNull(commissionPlans.deletedAt)))
      .orderBy(desc(commissionPlans.createdAt)),
    db
      .select()
      .from(commissionLedgerEntries)
      .where(
        and(
          eq(commissionLedgerEntries.tenantId, ctx.tenantId),
          isNull(commissionLedgerEntries.deletedAt)
        )
      )
      .orderBy(desc(commissionLedgerEntries.createdAt))
      .limit(200),
    db
      .select()
      .from(commissionPayoutBatches)
      .where(
        and(
          eq(commissionPayoutBatches.tenantId, ctx.tenantId),
          isNull(commissionPayoutBatches.deletedAt)
        )
      )
      .orderBy(desc(commissionPayoutBatches.createdAt)),
    db
      .select({
        id: students.id,
        fullName: students.fullName,
        enrollmentNumber: students.enrollmentNumber,
        mobile: students.mobile,
        programId: students.programId,
        consultantId: students.consultantId,
        lifecycleStatus: students.lifecycleStatus,
      })
      .from(students)
      .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt))),
    db
      .select({ id: programs.id, name: programs.name })
      .from(programs)
      .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
  ]);

  return NextResponse.json({
    consultants: consultantList,
    plans: planList,
    ledger: ledgerList,
    payoutBatches: batchList,
    students: studentList,
    programs: progList,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_CONSULTANT"),
    name: z.string().min(2),
    firmName: z.string().optional().default(""),
    consultantType: z.string().default("INDIVIDUAL"),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    email: z.string().email().optional().or(z.literal("")),
    pan: z.string().optional().default(""),
    bankAccount: z.string().optional().default(""),
    ifscCode: z.string().optional().default(""),
    upiId: z.string().optional().default(""),
    territory: z.string().optional().default(""),
  }),
  z.object({
    action: z.literal("CREATE_PLAN"),
    name: z.string().min(2),
    basis: z.enum(["FIXED", "PCT_TUITION", "PCT_TOTAL", "PCT_COLLECTED"]),
    triggerEvent: z
      .enum([
        "FIRST_INSTALLMENT_PAID",
        "APPLICATION_FEE_PAID",
        "ADMISSION_CONFIRMED",
        "FULL_YEAR1_PAID",
      ])
      .default("FIRST_INSTALLMENT_PAID"),
    flatAmountPaise: z.number().int().min(0).default(0),
    rateBps: z.number().int().min(0).max(10000).default(0),
    holdPeriodDays: z.number().int().min(0).max(180).default(15),
    tds194hRateBps: z.number().int().min(0).max(3000).default(500),
  }),
  z.object({
    action: z.literal("ACCRUE_COMMISSION"),
    consultantId: z.string().uuid(),
    studentId: z.string().uuid().optional(),
    planId: z.string().uuid(),
    tuitionFeePaise: z.number().int().min(0).default(5000000),
    totalFeePaise: z.number().int().min(0).default(6000000),
    collectedFeePaise: z.number().int().min(0).default(3000000),
    narration: z.string().min(2),
  }),
  z.object({
    action: z.literal("RECORD_CLAWBACK"),
    consultantId: z.string().uuid(),
    studentId: z.string().uuid().optional(),
    accruedCommissionPaise: z.number().int().min(1),
    refundAmountPaise: z.number().int().min(1),
    feePaidPaise: z.number().int().min(1),
    narration: z.string().min(2),
  }),
  z.object({
    action: z.literal("CREATE_PAYOUT_BATCH"),
    consultantId: z.string().uuid(),
    periodLabel: z.string().min(2),
    paymentMode: z.enum(["NEFT", "UPI", "CHEQUE"]).default("NEFT"),
    utrNumber: z.string().min(3),
  }),
  z.object({
    action: z.literal("APPROVE_CONSULTANT"),
    consultantId: z.string().uuid(),
  }),
]);

async function getLatestBalance(tenantId: string, consultantId: string): Promise<number> {
  const [latest] = await db
    .select({ runningBalancePaise: commissionLedgerEntries.runningBalancePaise })
    .from(commissionLedgerEntries)
    .where(
      and(
        eq(commissionLedgerEntries.tenantId, tenantId),
        eq(commissionLedgerEntries.consultantId, consultantId)
      )
    )
    .orderBy(desc(commissionLedgerEntries.createdAt))
    .limit(1);
  return latest?.runningBalancePaise ?? 0;
}

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("consultants", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;

  if (d.action === "APPROVE_CONSULTANT") {
    const [updated] = await db
      .update(consultants)
      .set({ status: "ACTIVE", updatedAt: new Date() })
      .where(and(eq(consultants.id, d.consultantId), eq(consultants.tenantId, ctx.tenantId)))
      .returning();
    return NextResponse.json({ consultant: updated });
  }

  if (d.action === "CREATE_CONSULTANT") {
    const referralCode = `REF-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const [created] = await db
      .insert(consultants)
      .values({
        tenantId: ctx.tenantId,
        consultantType: d.consultantType,
        name: d.name,
        firmName: d.firmName || null,
        phone: d.phone,
        email: d.email || null,
        pan: d.pan || null,
        bankAccountMasked: d.bankAccount ? maskBankAccount(d.bankAccount) : null,
        bankAccountEncrypted: d.bankAccount ? encryptSensitive(d.bankAccount) : null,
        ifscCode: d.ifscCode || null,
        upiId: d.upiId || null,
        territory: d.territory || null,
        referralCode,
        status: "ACTIVE",
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ consultant: created });
  }

  if (d.action === "CREATE_PLAN") {
    const [plan] = await db
      .insert(commissionPlans)
      .values({
        tenantId: ctx.tenantId,
        name: d.name,
        basis: d.basis,
        triggerEvent: d.triggerEvent,
        flatAmountPaise: d.flatAmountPaise,
        rateBps: d.rateBps,
        holdPeriodDays: d.holdPeriodDays,
        tds194hRateBps: d.tds194hRateBps,
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ plan });
  }

  if (d.action === "ACCRUE_COMMISSION") {
    const [plan] = await db
      .select()
      .from(commissionPlans)
      .where(
        and(eq(commissionPlans.id, d.planId), eq(commissionPlans.tenantId, ctx.tenantId))
      )
      .limit(1);

    if (!plan) {
      return NextResponse.json({ error: "Commission plan not found" }, { status: 404 });
    }

    const calc = calculateCommission({
      plan: {
        basis: plan.basis,
        flatAmountPaise: plan.flatAmountPaise,
        rateBps: plan.rateBps,
        holdPeriodDays: plan.holdPeriodDays,
        tds194hRateBps: plan.tds194hRateBps,
      },
      admissionsCountThisYear: 1,
      tuitionFeePaise: d.tuitionFeePaise,
      totalFeePaise: d.totalFeePaise,
      collectedFeePaise: d.collectedFeePaise,
    });

    const currentBal = await getLatestBalance(ctx.tenantId, d.consultantId);
    const nextBal = currentBal + calc.grossCommissionPaise;

    const [entry] = await db
      .insert(commissionLedgerEntries)
      .values({
        tenantId: ctx.tenantId,
        consultantId: d.consultantId,
        studentId: d.studentId ?? null,
        planId: plan.id,
        entryType: "ACCRUAL",
        amountPaise: calc.grossCommissionPaise,
        runningBalancePaise: nextBal,
        status: calc.status,
        narration: d.narration,
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ entry, calculation: calc });
  }

  if (d.action === "RECORD_CLAWBACK") {
    const clawback = calculateClawbackPaise(
      d.accruedCommissionPaise,
      d.refundAmountPaise,
      d.feePaidPaise
    );
    const currentBal = await getLatestBalance(ctx.tenantId, d.consultantId);
    const nextBal = currentBal - clawback;

    const [entry] = await db
      .insert(commissionLedgerEntries)
      .values({
        tenantId: ctx.tenantId,
        consultantId: d.consultantId,
        studentId: d.studentId ?? null,
        entryType: "CLAWBACK",
        amountPaise: -clawback,
        runningBalancePaise: nextBal,
        status: nextBal < 0 ? "RECOVERABLE" : "PAYABLE",
        narration: d.narration,
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ entry, clawbackPaise: clawback });
  }

  // CREATE_PAYOUT_BATCH (with TDS 194H 5%)
  const currentBal = await getLatestBalance(ctx.tenantId, d.consultantId);
  if (currentBal <= 0) {
    return NextResponse.json(
      { error: "No positive payable balance for this consultant." },
      { status: 400 }
    );
  }

  const tdsPaise = Math.round((currentBal * 500) / 10000);
  const netPaise = currentBal - tdsPaise;
  const batchNo = `PAY-${Date.now().toString().slice(-6)}`;

  await db.insert(commissionLedgerEntries).values({
    tenantId: ctx.tenantId,
    consultantId: d.consultantId,
    entryType: "TDS_DEDUCTION",
    amountPaise: -tdsPaise,
    runningBalancePaise: netPaise,
    status: "PAID",
    narration: `TDS u/s 194H (5%) for ${d.periodLabel} (${batchNo})`,
    createdBy: ctx.userId,
  });

  await db.insert(commissionLedgerEntries).values({
    tenantId: ctx.tenantId,
    consultantId: d.consultantId,
    entryType: "PAYOUT",
    amountPaise: -netPaise,
    runningBalancePaise: 0,
    status: "PAID",
    narration: `Payout ${batchNo} via ${d.paymentMode} UTR ${d.utrNumber}`,
    createdBy: ctx.userId,
  });

  const [batch] = await db
    .insert(commissionPayoutBatches)
    .values({
      tenantId: ctx.tenantId,
      batchNumber: batchNo,
      periodLabel: d.periodLabel,
      totalGrossPaise: currentBal,
      totalTdsPaise: tdsPaise,
      totalNetPaise: netPaise,
      status: "PAID",
      paymentMode: d.paymentMode,
      utrNumber: d.utrNumber,
      approvedBy: ctx.userId,
      paidAt: new Date(),
      createdBy: ctx.userId,
    })
    .returning();

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "CONSULTANT_PAYOUT_PROCESSED",
    entityType: "commission_payout_batch",
    entityId: batch.id,
    newValues: { batchNo, gross: currentBal, tds: tdsPaise, net: netPaise },
  });

  return NextResponse.json({ batch });
}
