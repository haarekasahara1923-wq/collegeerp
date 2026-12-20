import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { accounts, voucherLines, vouchers } from "@/db/schema";

export async function ensureDefaultAccounts(tenantId: string): Promise<{
  bankAccountId: string;
  feeIncomeAccountId: string;
  commissionExpenseAccountId: string;
  commissionPayableAccountId: string;
  tdsPayableAccountId: string;
}> {
  const defaults: Array<{
    code: string;
    name: string;
    accountGroup: "ASSET" | "LIABILITY" | "INCOME" | "EXPENSE" | "EQUITY";
  }> = [
    { code: "1001", name: "Bank / Razorpay Settlement A/c", accountGroup: "ASSET" },
    { code: "4001", name: "Student Tuition & Fee Income", accountGroup: "INCOME" },
    { code: "5001", name: "Admission Commission Expense", accountGroup: "EXPENSE" },
    { code: "2001", name: "Commission Payable A/c", accountGroup: "LIABILITY" },
    { code: "2002", name: "TDS Payable (194H / 192)", accountGroup: "LIABILITY" },
  ];

  const ids: Record<string, string> = {};
  for (const def of defaults) {
    const [existing] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.tenantId, tenantId),
          eq(accounts.code, def.code),
          isNull(accounts.deletedAt)
        )
      )
      .limit(1);

    if (existing) {
      ids[def.code] = existing.id;
    } else {
      const [created] = await db
        .insert(accounts)
        .values({
          tenantId,
          code: def.code,
          name: def.name,
          accountGroup: def.accountGroup,
          isSystem: true,
        })
        .returning({ id: accounts.id });
      ids[def.code] = created.id;
    }
  }

  return {
    bankAccountId: ids["1001"],
    feeIncomeAccountId: ids["4001"],
    commissionExpenseAccountId: ids["5001"],
    commissionPayableAccountId: ids["2001"],
    tdsPayableAccountId: ids["2002"],
  };
}

export async function postBalancedVoucher(params: {
  tenantId: string;
  instituteId?: string | null;
  voucherType: "RECEIPT" | "PAYMENT" | "JOURNAL" | "CONTRA";
  narration: string;
  lines: Array<{ accountId: string; debitPaise: number; creditPaise: number }>;
  createdBy?: string | null;
}) {
  const totalDebit = params.lines.reduce((s, l) => s + l.debitPaise, 0);
  const totalCredit = params.lines.reduce((s, l) => s + l.creditPaise, 0);
  if (totalDebit !== totalCredit || totalDebit <= 0) {
    throw new Error("VOUCHER_UNBALANCED");
  }

  const voucherNumber = `${params.voucherType.slice(0, 3)}-${Date.now().toString().slice(-7)}`;
  const [voucher] = await db
    .insert(vouchers)
    .values({
      tenantId: params.tenantId,
      instituteId: params.instituteId ?? null,
      voucherNumber,
      voucherType: params.voucherType,
      narration: params.narration,
      status: "POSTED",
      createdBy: params.createdBy ?? null,
    })
    .returning();

  await db.insert(voucherLines).values(
    params.lines.map((l) => ({
      tenantId: params.tenantId,
      voucherId: voucher.id,
      accountId: l.accountId,
      debitPaise: l.debitPaise,
      creditPaise: l.creditPaise,
      createdBy: params.createdBy ?? null,
    }))
  );

  return voucher;
}
