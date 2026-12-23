import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { employees, payrollRuns, payslips } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { generateBrandedPdf } from "@/lib/pdf";
import { formatPaise } from "@/lib/utils";
import { getCollegeBranding } from "@/lib/pdf-branding";

export async function GET(
  _req: NextRequest,
  { params }: { params: { payslipId: string } }
) {
  let ctx;
  try {
    ctx = await requirePermission("hr_payroll", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [slip] = await db
    .select()
    .from(payslips)
    .where(and(eq(payslips.id, params.payslipId), eq(payslips.tenantId, ctx.tenantId)))
    .limit(1);

  if (!slip) {
    return NextResponse.json({ error: "Payslip not found" }, { status: 404 });
  }

  const [emp] = await db
    .select()
    .from(employees)
    .where(eq(employees.id, slip.employeeId))
    .limit(1);

  const [run] = await db
    .select()
    .from(payrollRuns)
    .where(eq(payrollRuns.id, slip.payrollRunId))
    .limit(1);

  const branding = await getCollegeBranding(ctx.tenantId, emp?.instituteId ?? null);

  const pdfBytes = await generateBrandedPdf({
    institutionName: branding.name,
    branding,
    title: `SALARY PAYSLIP — ${run?.monthYear ?? ""}`,
    subtitle: `Employee: ${emp?.fullName ?? ""} (${emp?.employeeCode ?? ""}) • ${emp?.designation ?? ""}`,
    lines: [
      { label: "Gross Earnings", value: formatPaise(slip.grossPaise) },
      { label: "EPF (Employee)", value: formatPaise(slip.pfEmployeePaise) },
      { label: "ESI (Employee)", value: formatPaise(slip.esiEmployeePaise) },
      { label: "Professional Tax", value: formatPaise(slip.ptPaise) },
      { label: "TDS u/s 192", value: formatPaise(slip.tds192Paise) },
      ...(slip.lwpDeductionPaise > 0
        ? [{ label: `LWP Deduction (${slip.lwpDays}d)`, value: formatPaise(slip.lwpDeductionPaise) }]
        : []),
      { label: "Net Pay Credited", value: formatPaise(slip.netPayPaise) },
    ],
    footerNote: "System generated payslip. No signature required.",
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="payslip-${emp?.employeeCode ?? "emp"}.pdf"`,
    },
  });
}
