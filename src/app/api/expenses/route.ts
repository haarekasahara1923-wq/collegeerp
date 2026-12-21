import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, expenseHeads, expenses, institutes } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { ensureDefaultAccounts, postBalancedVoucher } from "@/lib/engines/accounting";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("accounting", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [heads, list, instList] = await Promise.all([
    db
      .select()
      .from(expenseHeads)
      .where(and(eq(expenseHeads.tenantId, ctx.tenantId), isNull(expenseHeads.deletedAt)))
      .orderBy(desc(expenseHeads.createdAt)),
    db
      .select()
      .from(expenses)
      .where(and(eq(expenses.tenantId, ctx.tenantId), isNull(expenses.deletedAt)))
      .orderBy(desc(expenses.createdAt)),
    db
      .select({ id: institutes.id, name: institutes.name })
      .from(institutes)
      .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
  ]);

  return NextResponse.json({
    expenseHeads: heads,
    expenses: list,
    institutes: instList,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_HEAD"),
    code: z.string().min(2).max(32),
    name: z.string().min(2).max(120),
    description: z.string().optional().default(""),
  }),
  z.object({
    action: z.literal("CREATE_EXPENSE"),
    instituteId: z.string().uuid().optional(),
    expenseHeadId: z.string().uuid(),
    amountPaise: z.number().int().min(100),
    paymentMode: z.enum(["CASH", "UPI", "NEFT", "BANK", "CHEQUE"]).default("CASH"),
    expenseDate: z.string().min(4),
    narration: z.string().min(2),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("accounting", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.action === "CREATE_HEAD") {
    const [head] = await db
      .insert(expenseHeads)
      .values({
        tenantId: ctx.tenantId,
        code: d.code.toUpperCase().replace(/\s+/g, "_"),
        name: d.name,
        description: d.description || null,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ expenseHead: head });
  }

  const [head] = await db
    .select()
    .from(expenseHeads)
    .where(and(eq(expenseHeads.id, d.expenseHeadId), eq(expenseHeads.tenantId, ctx.tenantId)))
    .limit(1);

  if (!head) {
    return NextResponse.json({ error: "Expense head not found" }, { status: 404 });
  }

  const coa = await ensureDefaultAccounts(ctx.tenantId);

  // Ensure General Operating Expense account exists in CoA
  let [expAccount] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.tenantId, ctx.tenantId), eq(accounts.code, "5002")))
    .limit(1);

  if (!expAccount) {
    const [createdAcc] = await db
      .insert(accounts)
      .values({
        tenantId: ctx.tenantId,
        code: "5002",
        name: "College Operating Expenses",
        accountGroup: "EXPENSE",
        isSystem: true,
      })
      .returning({ id: accounts.id });
    expAccount = createdAcc;
  }

  const voucher = await postBalancedVoucher({
    tenantId: ctx.tenantId,
    instituteId: d.instituteId ?? null,
    voucherType: "PAYMENT",
    narration: `Expense [${head.name}]: ${d.narration} (${d.paymentMode})`,
    lines: [
      { accountId: expAccount.id, debitPaise: d.amountPaise, creditPaise: 0 },
      { accountId: coa.bankAccountId, debitPaise: 0, creditPaise: d.amountPaise },
    ],
    createdBy: ctx.userId,
  });

  const [expense] = await db
    .insert(expenses)
    .values({
      tenantId: ctx.tenantId,
      instituteId: d.instituteId ?? null,
      expenseHeadId: head.id,
      amountPaise: d.amountPaise,
      paymentMode: d.paymentMode,
      expenseDate: d.expenseDate,
      narration: d.narration,
      voucherId: voucher.id,
      createdBy: ctx.userId,
    })
    .returning();

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "EXPENSE_RECORDED",
    entityType: "expense",
    entityId: expense.id,
    newValues: { head: head.name, amountPaise: d.amountPaise, voucherId: voucher.id },
  });

  return NextResponse.json({ expense, voucher });
}
