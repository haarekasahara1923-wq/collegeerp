import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import {
  commissionLedgerEntries,
  expenseHeads,
  expenses,
  feePayments,
  payrollRuns,
  tenants,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { formatDate, formatPaise } from "@/lib/utils";

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("accounting", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const format = (req.nextUrl.searchParams.get("format") || "json").toLowerCase();

  const [tenantRow, feePays, commEntries, salaryRuns, expList, headList] = await Promise.all([
    db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, ctx.tenantId)).limit(1),
    db
      .select()
      .from(feePayments)
      .where(and(eq(feePayments.tenantId, ctx.tenantId), isNull(feePayments.deletedAt)))
      .orderBy(desc(feePayments.paidAt)),
    db
      .select()
      .from(commissionLedgerEntries)
      .where(
        and(
          eq(commissionLedgerEntries.tenantId, ctx.tenantId),
          isNull(commissionLedgerEntries.deletedAt)
        )
      )
      .orderBy(desc(commissionLedgerEntries.createdAt)),
    db
      .select()
      .from(payrollRuns)
      .where(and(eq(payrollRuns.tenantId, ctx.tenantId), isNull(payrollRuns.deletedAt)))
      .orderBy(desc(payrollRuns.createdAt)),
    db
      .select()
      .from(expenses)
      .where(and(eq(expenses.tenantId, ctx.tenantId), isNull(expenses.deletedAt)))
      .orderBy(desc(expenses.createdAt)),
    db
      .select()
      .from(expenseHeads)
      .where(and(eq(expenseHeads.tenantId, ctx.tenantId), isNull(expenseHeads.deletedAt))),
  ]);

  const headMap = new Map(headList.map((h) => [h.id, h.name]));

  const totalFeeIncomePaise = feePays
    .filter((p) => p.status === "CAPTURED")
    .reduce((s, p) => s + p.amountPaise, 0);

  const totalCommissionExpensePaise = commEntries.reduce((s, c) => {
    if (c.entryType === "ACCRUAL" || c.entryType === "ADJUSTMENT" || c.entryType === "CLAWBACK") {
      return s + c.amountPaise;
    }
    return s;
  }, 0);

  const totalSalaryExpensePaise = salaryRuns.reduce((s, r) => s + r.totalGrossPaise, 0);

  const expenseByHeadMap = new Map<string, number>();
  let totalOperatingExpensesPaise = 0;
  for (const ex of expList) {
    const headName = headMap.get(ex.expenseHeadId) ?? "General Expense";
    expenseByHeadMap.set(headName, (expenseByHeadMap.get(headName) ?? 0) + ex.amountPaise);
    totalOperatingExpensesPaise += ex.amountPaise;
  }

  const headWiseExpenses = Array.from(expenseByHeadMap.entries()).map(([headName, amountPaise]) => ({
    headName,
    amountPaise,
  }));

  const totalIncomePaise = totalFeeIncomePaise;
  const totalExpensePaise =
    totalCommissionExpensePaise + totalSalaryExpensePaise + totalOperatingExpensesPaise;
  const netProfitPaise = totalIncomePaise - totalExpensePaise;

  // Consolidated College Ledger Entries
  const collegeLedger: Array<{
    date: string;
    source: string;
    narration: string;
    creditPaise: number;
    debitPaise: number;
  }> = [
    ...feePays
      .filter((p) => p.status === "CAPTURED")
      .map((p) => ({
        date: formatDate(p.paidAt),
        source: "FEE LEDGER",
        narration: `Fee Receipt ${p.receiptNumber} (${p.mode})`,
        creditPaise: p.amountPaise,
        debitPaise: 0,
      })),
    ...commEntries
      .filter((c) => c.entryType === "ACCRUAL" || c.entryType === "CLAWBACK")
      .map((c) => ({
        date: formatDate(c.createdAt),
        source: "COMMISSION LEDGER",
        narration: c.narration,
        creditPaise: c.amountPaise < 0 ? Math.abs(c.amountPaise) : 0,
        debitPaise: c.amountPaise > 0 ? c.amountPaise : 0,
      })),
    ...salaryRuns.map((r) => ({
      date: formatDate(r.createdAt),
      source: "SALARY LEDGER",
      narration: `Payroll Run — ${r.monthYear}`,
      creditPaise: 0,
      debitPaise: r.totalGrossPaise,
    })),
    ...expList.map((ex) => ({
      date: ex.expenseDate,
      source: `EXPENSE (${headMap.get(ex.expenseHeadId) ?? "General"})`,
      narration: `${ex.narration} (${ex.paymentMode})`,
      creditPaise: 0,
      debitPaise: ex.amountPaise,
    })),
  ];

  if (format === "pdf") {
    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let y = 795;
    page.drawText(tenantRow[0]?.name ?? "CollegeOS", {
      x: 40,
      y,
      size: 14,
      font: fontBold,
      color: rgb(0.11, 0.25, 0.56),
    });
    y -= 20;
    page.drawText("PROFIT & LOSS ACCOUNT & CONSOLIDATED COLLEGE LEDGER", {
      x: 40,
      y,
      size: 11,
      font: fontBold,
    });
    y -= 26;

    const pnlRows: Array<[string, string]> = [
      ["INCOME — Fee Ledger (Total Fee Collections)", formatPaise(totalFeeIncomePaise)],
      ["EXPENSE — Commission Ledger (Consultant Commissions)", formatPaise(totalCommissionExpensePaise)],
      ["EXPENSE — Salary Ledger (Staff Payroll)", formatPaise(totalSalaryExpensePaise)],
      ...headWiseExpenses.map((h): [string, string] => [
        `EXPENSE — ${h.headName}`,
        formatPaise(h.amountPaise),
      ]),
      ["TOTAL INCOME", formatPaise(totalIncomePaise)],
      ["TOTAL EXPENSES", formatPaise(totalExpensePaise)],
      [
        netProfitPaise >= 0 ? "NET PROFIT / SURPLUS" : "NET LOSS / DEFICIT",
        formatPaise(Math.abs(netProfitPaise)),
      ],
    ];

    for (const [label, val] of pnlRows) {
      if (y < 70) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 795;
      }
      page.drawText(label, { x: 40, y, size: 9.5, font: fontBold });
      page.drawText(val, { x: 420, y, size: 9.5, font: fontBold });
      y -= 20;
    }

    y -= 14;
    page.drawText("CONSOLIDATED COLLEGE LEDGER ENTRIES", { x: 40, y, size: 10, font: fontBold });
    y -= 18;
    page.drawText("Date", { x: 40, y, size: 8, font: fontBold });
    page.drawText("Source Ledger", { x: 105, y, size: 8, font: fontBold });
    page.drawText("Income (Cr)", { x: 240, y, size: 8, font: fontBold });
    page.drawText("Expense (Dr)", { x: 320, y, size: 8, font: fontBold });
    page.drawText("Narration", { x: 400, y, size: 8, font: fontBold });
    y -= 15;

    for (const row of collegeLedger) {
      if (y < 55) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 795;
      }
      page.drawText(row.date.slice(0, 12), { x: 40, y, size: 7.5, font: fontRegular });
      page.drawText(row.source.slice(0, 22), { x: 105, y, size: 7.5, font: fontRegular });
      page.drawText(formatPaise(row.creditPaise), { x: 240, y, size: 7.5, font: fontRegular });
      page.drawText(formatPaise(row.debitPaise), { x: 320, y, size: 7.5, font: fontRegular });
      page.drawText(row.narration.slice(0, 32), { x: 400, y, size: 7.5, font: fontRegular });
      y -= 15;
    }

    const bytes = await pdfDoc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="profit-loss-college-ledger.pdf"`,
      },
    });
  }

  return NextResponse.json({
    summary: {
      totalFeeIncomePaise,
      totalCommissionExpensePaise,
      totalSalaryExpensePaise,
      totalOperatingExpensesPaise,
      totalIncomePaise,
      totalExpensePaise,
      netProfitPaise,
      headWiseExpenses,
    },
    collegeLedger,
  });
}
