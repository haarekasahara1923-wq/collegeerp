import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, voucherLines, vouchers } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { ensureDefaultAccounts, postBalancedVoucher } from "@/lib/engines/accounting";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("accounting", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureDefaultAccounts(ctx.tenantId);

  const [coa, voucherList, lineList] = await Promise.all([
    db
      .select()
      .from(accounts)
      .where(and(eq(accounts.tenantId, ctx.tenantId), isNull(accounts.deletedAt))),
    db
      .select()
      .from(vouchers)
      .where(and(eq(vouchers.tenantId, ctx.tenantId), isNull(vouchers.deletedAt)))
      .orderBy(desc(vouchers.createdAt))
      .limit(50),
    db
      .select()
      .from(voucherLines)
      .where(and(eq(voucherLines.tenantId, ctx.tenantId), isNull(voucherLines.deletedAt))),
  ]);

  const totalsByAccount = new Map<string, { debit: number; credit: number }>();
  for (const l of lineList) {
    const prev = totalsByAccount.get(l.accountId) ?? { debit: 0, credit: 0 };
    totalsByAccount.set(l.accountId, {
      debit: prev.debit + l.debitPaise,
      credit: prev.credit + l.creditPaise,
    });
  }

  const trialBalance = coa.map((acc) => {
    const t = totalsByAccount.get(acc.id) ?? { debit: 0, credit: 0 };
    return {
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      accountGroup: acc.accountGroup,
      debitPaise: t.debit,
      creditPaise: t.credit,
    };
  });

  const totalDebitPaise = trialBalance.reduce((s, r) => s + r.debitPaise, 0);
  const totalCreditPaise = trialBalance.reduce((s, r) => s + r.creditPaise, 0);

  return NextResponse.json({
    accounts: coa,
    vouchers: voucherList,
    trialBalance,
    totalDebitPaise,
    totalCreditPaise,
    differencePaise: totalDebitPaise - totalCreditPaise,
  });
}

const voucherSchema = z.object({
  voucherType: z.enum(["RECEIPT", "PAYMENT", "JOURNAL", "CONTRA"]),
  narration: z.string().min(2),
  debitAccountId: z.string().uuid(),
  creditAccountId: z.string().uuid(),
  amountPaise: z.number().int().min(100),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("accounting", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = voucherSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid voucher data" }, { status: 400 });
  }

  const v = await postBalancedVoucher({
    tenantId: ctx.tenantId,
    voucherType: parsed.data.voucherType,
    narration: parsed.data.narration,
    lines: [
      { accountId: parsed.data.debitAccountId, debitPaise: parsed.data.amountPaise, creditPaise: 0 },
      { accountId: parsed.data.creditAccountId, debitPaise: 0, creditPaise: parsed.data.amountPaise },
    ],
    createdBy: ctx.userId,
  });

  return NextResponse.json({ voucher: v });
}
