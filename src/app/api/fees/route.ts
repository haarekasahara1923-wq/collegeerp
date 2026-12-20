import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  commissionLedgerEntries,
  commissionPlans,
  feeDemands,
  feeHeads,
  feeLedgerEntries,
  feePayments,
  institutes,
  programs,
  students,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { ensureDefaultAccounts, postBalancedVoucher } from "@/lib/engines/accounting";
import { calculateCommission } from "@/lib/engines/commission";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("fees", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [heads, demands, payments, ledger, studentList, instList, progList] = await Promise.all([
    db
      .select()
      .from(feeHeads)
      .where(and(eq(feeHeads.tenantId, ctx.tenantId), isNull(feeHeads.deletedAt))),
    db
      .select()
      .from(feeDemands)
      .where(and(eq(feeDemands.tenantId, ctx.tenantId), isNull(feeDemands.deletedAt)))
      .orderBy(desc(feeDemands.createdAt)),
    db
      .select()
      .from(feePayments)
      .where(and(eq(feePayments.tenantId, ctx.tenantId), isNull(feePayments.deletedAt)))
      .orderBy(desc(feePayments.createdAt)),
    db
      .select()
      .from(feeLedgerEntries)
      .where(and(eq(feeLedgerEntries.tenantId, ctx.tenantId), isNull(feeLedgerEntries.deletedAt)))
      .orderBy(desc(feeLedgerEntries.createdAt))
      .limit(200),
    db
      .select({
        id: students.id,
        fullName: students.fullName,
        enrollmentNumber: students.enrollmentNumber,
        mobile: students.mobile,
        category: students.category,
        instituteId: students.instituteId,
        programId: students.programId,
      })
      .from(students)
      .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt))),
    db
      .select({ id: institutes.id, name: institutes.name })
      .from(institutes)
      .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
    db
      .select({ id: programs.id, name: programs.name, instituteId: programs.instituteId })
      .from(programs)
      .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
  ]);

  return NextResponse.json({
    feeHeads: heads,
    demands,
    payments,
    ledger,
    students: studentList,
    institutes: instList,
    programs: progList,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_FEE_HEAD"),
    code: z.string().min(2).max(32),
    name: z.string().min(2).max(120),
    isGstApplicable: z.boolean().default(false),
    isRefundable: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("CREATE_DEMAND"),
    studentId: z.string().uuid(),
    semesterNumber: z.number().int().min(1).max(12).default(1),
    totalAmountPaise: z.number().int().min(100),
    waiverPaise: z.number().int().min(0).default(0),
    scholarshipPaise: z.number().int().min(0).default(0),
    previousDuesPaise: z.number().int().min(0).default(0),
    installmentsCount: z.number().int().min(1).max(12).default(1),
  }),
  z.object({
    action: z.literal("RECORD_PAYMENT"),
    demandId: z.string().uuid(),
    amountPaise: z.number().int().min(100),
    mode: z.enum(["CASH", "UPI", "NEFT", "CHEQUE", "DD", "RAZORPAY"]).default("UPI"),
    razorpayPaymentId: z.string().optional(),
  }),
  z.object({
    action: z.literal("CREATE_AND_PAY"),
    studentId: z.string().uuid(),
    semesterNumber: z.number().int().min(1).max(12).default(1),
    totalAmountPaise: z.number().int().min(100),
    waiverPaise: z.number().int().min(0).default(0),
    scholarshipPaise: z.number().int().min(0).default(0),
    previousDuesPaise: z.number().int().min(0).default(0),
    installmentsCount: z.number().int().min(1).max(12).default(1),
    depositAmountPaise: z.number().int().min(100),
    mode: z.enum(["CASH", "UPI", "NEFT", "CHEQUE", "DD", "RAZORPAY"]).default("UPI"),
  }),
]);

async function getLatestStudentFeeBalance(tenantId: string, studentId: string): Promise<number> {
  const [latest] = await db
    .select({ runningBalancePaise: feeLedgerEntries.runningBalancePaise })
    .from(feeLedgerEntries)
    .where(and(eq(feeLedgerEntries.tenantId, tenantId), eq(feeLedgerEntries.studentId, studentId)))
    .orderBy(desc(feeLedgerEntries.createdAt))
    .limit(1);
  return latest?.runningBalancePaise ?? 0;
}

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("fees", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;

  if (d.action === "CREATE_FEE_HEAD") {
    const [head] = await db
      .insert(feeHeads)
      .values({
        tenantId: ctx.tenantId,
        code: d.code.toUpperCase(),
        name: d.name,
        isGstApplicable: d.isGstApplicable,
        isRefundable: d.isRefundable,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ feeHead: head });
  }

  if (d.action === "CREATE_DEMAND") {
    const [student] = await db
      .select()
      .from(students)
      .where(and(eq(students.id, d.studentId), eq(students.tenantId, ctx.tenantId)))
      .limit(1);

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    const grossPaise = d.totalAmountPaise + d.previousDuesPaise;
    const concessionPaise = d.waiverPaise + d.scholarshipPaise;
    const netPayablePaise = Math.max(0, grossPaise - concessionPaise);

    const [demand] = await db
      .insert(feeDemands)
      .values({
        tenantId: ctx.tenantId,
        instituteId: student.instituteId,
        studentId: student.id,
        semesterNumber: d.semesterNumber,
        totalAmountPaise: grossPaise,
        waiverPaise: d.waiverPaise,
        scholarshipPaise: d.scholarshipPaise,
        previousDuesPaise: d.previousDuesPaise,
        concessionPaise,
        installmentsCount: d.installmentsCount,
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        status: netPayablePaise === 0 ? "PAID" : "PENDING",
        createdBy: ctx.userId,
      })
      .returning();

    const prevBal = await getLatestStudentFeeBalance(ctx.tenantId, student.id);
    await db.insert(feeLedgerEntries).values({
      tenantId: ctx.tenantId,
      studentId: student.id,
      demandId: demand.id,
      entryType: "DEMAND",
      debitPaise: netPayablePaise,
      creditPaise: 0,
      runningBalancePaise: prevBal + netPayablePaise,
      narration: `Fee Demand (Sem ${d.semesterNumber}, ${d.installmentsCount} Installment(s))`,
      createdBy: ctx.userId,
    });

    return NextResponse.json({ demand });
  }

  // CREATE_AND_PAY or RECORD_PAYMENT
  let targetDemand;
  let payAmountPaise = 0;
  let payMode: "CASH" | "UPI" | "NEFT" | "CHEQUE" | "DD" | "RAZORPAY" = "UPI";
  let rzpPayId: string | null = null;

  if (d.action === "CREATE_AND_PAY") {
    const [st] = await db
      .select()
      .from(students)
      .where(and(eq(students.id, d.studentId), eq(students.tenantId, ctx.tenantId)))
      .limit(1);

    if (!st) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    const grossPaise = d.totalAmountPaise + d.previousDuesPaise;
    const concessionPaise = d.waiverPaise + d.scholarshipPaise;
    const netPayablePaise = Math.max(0, grossPaise - concessionPaise);

    const [createdDemand] = await db
      .insert(feeDemands)
      .values({
        tenantId: ctx.tenantId,
        instituteId: st.instituteId,
        studentId: st.id,
        semesterNumber: d.semesterNumber,
        totalAmountPaise: grossPaise,
        waiverPaise: d.waiverPaise,
        scholarshipPaise: d.scholarshipPaise,
        previousDuesPaise: d.previousDuesPaise,
        concessionPaise,
        installmentsCount: d.installmentsCount,
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        status: "PENDING",
        createdBy: ctx.userId,
      })
      .returning();

    const prevDemandBal = await getLatestStudentFeeBalance(ctx.tenantId, st.id);
    await db.insert(feeLedgerEntries).values({
      tenantId: ctx.tenantId,
      studentId: st.id,
      demandId: createdDemand.id,
      entryType: "DEMAND",
      debitPaise: netPayablePaise,
      creditPaise: 0,
      runningBalancePaise: prevDemandBal + netPayablePaise,
      narration: `Fee Demand (Sem ${d.semesterNumber}, ${d.installmentsCount} Installment(s))`,
      createdBy: ctx.userId,
    });

    targetDemand = createdDemand;
    payAmountPaise = d.depositAmountPaise;
    payMode = d.mode;
  } else {
    const [existingDemand] = await db
      .select()
      .from(feeDemands)
      .where(and(eq(feeDemands.id, d.demandId), eq(feeDemands.tenantId, ctx.tenantId)))
      .limit(1);

    if (!existingDemand) {
      return NextResponse.json({ error: "Fee demand not found" }, { status: 404 });
    }
    targetDemand = existingDemand;
    payAmountPaise = d.amountPaise;
    payMode = d.mode;
    rzpPayId = d.razorpayPaymentId ?? null;
  }

  const demand = targetDemand;
  const receiptNo = `RCPT/${new Date().getFullYear().toString().slice(-2)}/${Date.now()
    .toString()
    .slice(-6)}`;

  const [payment] = await db
    .insert(feePayments)
    .values({
      tenantId: ctx.tenantId,
      instituteId: demand.instituteId,
      demandId: demand.id,
      studentId: demand.studentId,
      amountPaise: payAmountPaise,
      mode: payMode,
      receiptNumber: receiptNo,
      razorpayPaymentId: rzpPayId,
      status: "CAPTURED",
      createdBy: ctx.userId,
    })
    .returning();

  const newPaid = demand.paidAmountPaise + payAmountPaise;
  const netDue = Math.max(0, demand.totalAmountPaise - demand.concessionPaise);
  const newStatus = newPaid >= netDue ? "PAID" : "PARTIAL";

  await db
    .update(feeDemands)
    .set({ paidAmountPaise: newPaid, status: newStatus, updatedAt: new Date() })
    .where(eq(feeDemands.id, demand.id));

  // Append Fee Ledger entry
  const prevBal = await getLatestStudentFeeBalance(ctx.tenantId, demand.studentId);
  await db.insert(feeLedgerEntries).values({
    tenantId: ctx.tenantId,
    studentId: demand.studentId,
    demandId: demand.id,
    paymentId: payment.id,
    entryType: "PAYMENT",
    debitPaise: 0,
    creditPaise: payAmountPaise,
    runningBalancePaise: Math.max(0, prevBal - payAmountPaise),
    receiptNumber: receiptNo,
    narration: `Fee Deposited via ${payMode} (${receiptNo})`,
    createdBy: ctx.userId,
  });

  // Auto-post balanced Receipt Voucher to GL
  const coa = await ensureDefaultAccounts(ctx.tenantId);
  await postBalancedVoucher({
    tenantId: ctx.tenantId,
    instituteId: demand.instituteId,
    voucherType: "RECEIPT",
    narration: `Fee Receipt ${receiptNo} (${payMode})`,
    lines: [
      { accountId: coa.bankAccountId, debitPaise: payAmountPaise, creditPaise: 0 },
      { accountId: coa.feeIncomeAccountId, debitPaise: 0, creditPaise: payAmountPaise },
    ],
    createdBy: ctx.userId,
  });

  // Auto-trigger Consultant Commission on first installment if student has consultantId
  const [student] = await db
    .select()
    .from(students)
    .where(eq(students.id, demand.studentId))
    .limit(1);

  if (student?.consultantId && demand.paidAmountPaise === 0) {
    const [plan] = await db
      .select()
      .from(commissionPlans)
      .where(
        and(
          eq(commissionPlans.tenantId, ctx.tenantId),
          eq(commissionPlans.isActive, true),
          isNull(commissionPlans.deletedAt)
        )
      )
      .limit(1);

    if (plan) {
      const calc = calculateCommission({
        plan: {
          basis: plan.basis,
          flatAmountPaise: plan.flatAmountPaise,
          rateBps: plan.rateBps,
          holdPeriodDays: plan.holdPeriodDays,
          tds194hRateBps: plan.tds194hRateBps,
        },
        admissionsCountThisYear: 1,
        tuitionFeePaise: demand.totalAmountPaise,
        totalFeePaise: demand.totalAmountPaise,
        collectedFeePaise: payAmountPaise,
      });

      const [latestLedger] = await db
        .select({ runningBalancePaise: commissionLedgerEntries.runningBalancePaise })
        .from(commissionLedgerEntries)
        .where(
          and(
            eq(commissionLedgerEntries.tenantId, ctx.tenantId),
            eq(commissionLedgerEntries.consultantId, student.consultantId)
          )
        )
        .orderBy(desc(commissionLedgerEntries.createdAt))
        .limit(1);

      const prevCommBal = latestLedger?.runningBalancePaise ?? 0;

      if (calc.grossCommissionPaise > 0) {
        await db.insert(commissionLedgerEntries).values({
          tenantId: ctx.tenantId,
          consultantId: student.consultantId,
          studentId: student.id,
          planId: plan.id,
          entryType: "ACCRUAL",
          amountPaise: calc.grossCommissionPaise,
          runningBalancePaise: prevCommBal + calc.grossCommissionPaise,
          status: calc.status,
          narration: `Auto-accrual on first installment (${receiptNo}) for ${student.fullName}`,
          createdBy: ctx.userId,
        });
      }
    }
  }

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "FEE_PAYMENT_RECORDED",
    entityType: "fee_payment",
    entityId: payment.id,
    newValues: { receiptNo, amountPaise: payAmountPaise, mode: payMode },
  });

  return NextResponse.json({ demand, payment });
}
