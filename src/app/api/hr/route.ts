import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  employees,
  institutes,
  leaves,
  payrollRuns,
  payslips,
  staffAttendance,
  tenantSettings,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { computeEmployeePayslip, type StatutoryPayrollConfig } from "@/lib/engines/payroll";

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("hr_payroll", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const exportRunId = req.nextUrl.searchParams.get("neftCsvRunId");
  if (exportRunId) {
    const slips = await db
      .select()
      .from(payslips)
      .where(and(eq(payslips.payrollRunId, exportRunId), eq(payslips.tenantId, ctx.tenantId)));
    const empList = await db
      .select()
      .from(employees)
      .where(eq(employees.tenantId, ctx.tenantId));
    const empMap = new Map(empList.map((e) => [e.id, e]));

    const lines = ["EmployeeCode,FullName,IFSC,NetPayINR"];
    for (const s of slips) {
      const emp = empMap.get(s.employeeId);
      lines.push(
        `${emp?.employeeCode ?? ""},${emp?.fullName ?? ""},${emp?.ifscCode ?? "N/A"},${(
          s.netPayPaise / 100
        ).toFixed(2)}`
      );
    }

    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="neft-payroll-${exportRunId.slice(0, 8)}.csv"`,
      },
    });
  }

  const [empList, runList, slipList, leaveList, instList] = await Promise.all([
    db
      .select()
      .from(employees)
      .where(and(eq(employees.tenantId, ctx.tenantId), isNull(employees.deletedAt)))
      .orderBy(desc(employees.createdAt)),
    db
      .select()
      .from(payrollRuns)
      .where(and(eq(payrollRuns.tenantId, ctx.tenantId), isNull(payrollRuns.deletedAt)))
      .orderBy(desc(payrollRuns.createdAt)),
    db
      .select()
      .from(payslips)
      .where(and(eq(payslips.tenantId, ctx.tenantId), isNull(payslips.deletedAt)))
      .orderBy(desc(payslips.createdAt))
      .limit(100),
    db
      .select()
      .from(leaves)
      .where(and(eq(leaves.tenantId, ctx.tenantId), isNull(leaves.deletedAt)))
      .orderBy(desc(leaves.createdAt)),
    db
      .select({ id: institutes.id, name: institutes.name })
      .from(institutes)
      .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
  ]);

  return NextResponse.json({
    employees: empList,
    payrollRuns: runList,
    payslips: slipList,
    leaves: leaveList,
    institutes: instList,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_EMPLOYEE"),
    instituteId: z.string().uuid(),
    fullName: z.string().min(2),
    designation: z.string().min(2),
    employeeType: z.string().default("TEACHING"),
    basicPaise: z.number().int().min(0),
    daPaise: z.number().int().min(0).default(0),
    hraPaise: z.number().int().min(0).default(0),
    specialAllowancePaise: z.number().int().min(0).default(0),
    ifscCode: z.string().optional().default(""),
    qualificationPhd: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("RUN_PAYROLL"),
    monthYear: z.string().min(4),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("hr_payroll", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.action === "CREATE_EMPLOYEE") {
    const code = `EMP-${Date.now().toString().slice(-5)}`;
    const [emp] = await db
      .insert(employees)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        employeeCode: code,
        fullName: d.fullName,
        designation: d.designation,
        employeeType: d.employeeType,
        basicPaise: d.basicPaise,
        daPaise: d.daPaise,
        hraPaise: d.hraPaise,
        specialAllowancePaise: d.specialAllowancePaise,
        ifscCode: d.ifscCode || null,
        qualificationPhd: d.qualificationPhd,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ employee: emp });
  }

  // RUN_PAYROLL
  const [settings] = await db
    .select({ statutoryConfig: tenantSettings.statutoryConfig })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, ctx.tenantId))
    .limit(1);

  const statCfg = (settings?.statutoryConfig ?? {}) as StatutoryPayrollConfig;

  const activeEmployees = await db
    .select()
    .from(employees)
    .where(
      and(
        eq(employees.tenantId, ctx.tenantId),
        eq(employees.status, "ACTIVE"),
        isNull(employees.deletedAt)
      )
    );

  if (activeEmployees.length === 0) {
    return NextResponse.json({ error: "No active employees found" }, { status: 400 });
  }

  const allStaffAtt = await db
    .select()
    .from(staffAttendance)
    .where(and(eq(staffAttendance.tenantId, ctx.tenantId), isNull(staffAttendance.deletedAt)));

  let totalGross = 0;
  let totalDeductions = 0;
  let totalNet = 0;

  const computed = activeEmployees.map((emp) => {
    const slip = computeEmployeePayslip(emp, statCfg);
    const lwpDays = allStaffAtt.filter(
      (a) =>
        (a.employeeId === emp.id || (emp.userId && a.userId === emp.userId)) &&
        (a.status === "LWP" || a.status === "ABSENT")
    ).length;
    const lwpDeductionPaise = lwpDays > 0 ? Math.round((slip.grossPaise / 30) * lwpDays) : 0;
    const netAfterLwp = Math.max(0, slip.netPayPaise - lwpDeductionPaise);

    totalGross += slip.grossPaise;
    totalDeductions += slip.totalDeductionsPaise + lwpDeductionPaise;
    totalNet += netAfterLwp;
    return { emp, slip, lwpDays, lwpDeductionPaise, netAfterLwp };
  });

  const [run] = await db
    .insert(payrollRuns)
    .values({
      tenantId: ctx.tenantId,
      monthYear: d.monthYear,
      totalGrossPaise: totalGross,
      totalDeductionsPaise: totalDeductions,
      totalNetPaise: totalNet,
      status: "LOCKED",
      createdBy: ctx.userId,
    })
    .returning();

  await db.insert(payslips).values(
    computed.map(({ emp, slip, lwpDays, lwpDeductionPaise, netAfterLwp }) => ({
      tenantId: ctx.tenantId,
      payrollRunId: run.id,
      employeeId: emp.id,
      grossPaise: slip.grossPaise,
      pfEmployeePaise: slip.pfEmployeePaise,
      pfEmployerPaise: slip.pfEmployerPaise,
      esiEmployeePaise: slip.esiEmployeePaise,
      ptPaise: slip.ptPaise,
      tds192Paise: slip.tds192Paise,
      lwpDays,
      lwpDeductionPaise,
      netPayPaise: netAfterLwp,
      createdBy: ctx.userId,
    }))
  );

  return NextResponse.json({ payrollRun: run, payslipCount: computed.length });
}
