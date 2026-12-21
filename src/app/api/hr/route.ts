import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { and, desc, eq, isNull, or } from "drizzle-orm";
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
  users,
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

  const [empList, runList, slipList, leaveList, instList, staffUsers] = await Promise.all([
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
    db
      .select({
        id: users.id,
        email: users.email,
        mobile: users.mobile,
        status: users.status,
        profileMetadata: users.profileMetadata,
      })
      .from(users)
      .where(
        and(
          eq(users.tenantId, ctx.tenantId),
          eq(users.accountType, "STAFF"),
          isNull(users.deletedAt)
        )
      ),
  ]);

  const userMap = new Map(staffUsers.map((u) => [u.id, u]));
  const enrichedEmployees = empList.map((e) => {
    const linkedUser = e.userId ? userMap.get(e.userId) : undefined;
    const dob = (linkedUser?.profileMetadata as { dob?: string } | null)?.dob ?? null;
    return {
      ...e,
      loginEmail: linkedUser?.email ?? null,
      loginMobile: linkedUser?.mobile ?? null,
      hasPortalLogin: Boolean(linkedUser),
      dob,
    };
  });

  return NextResponse.json({
    employees: enrichedEmployees,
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
    email: z.string().optional().default(""),
    mobile: z.string().optional().default(""),
    password: z.string().optional().default(""),
    dob: z.string().optional().default(""),
  }),
  z.object({
    action: z.literal("UPDATE_STAFF_DOB"),
    employeeId: z.string().uuid(),
    dob: z.string(),
  }),
  z.object({
    action: z.literal("TOGGLE_EMPLOYEE_STATUS"),
    employeeId: z.string().uuid(),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  }),
  z.object({
    action: z.literal("ENABLE_PORTAL_LOGIN"),
    employeeId: z.string().uuid(),
    email: z.string().optional().default(""),
    mobile: z.string().optional().default(""),
    password: z.string().optional().default(""),
    dob: z.string().optional().default(""),
  }),
  z.object({
    action: z.literal("UPDATE_STAFF_DOB"),
    employeeId: z.string().uuid(),
    dob: z.string(),
  }),
  z.object({
    action: z.literal("RUN_PAYROLL"),
    monthYear: z.string().min(4),
  }),
]);

async function ensureStaffUser(params: {
  tenantId: string;
  instituteId: string;
  fullName: string;
  email: string;
  mobile: string;
  password: string;
  dob?: string;
}) {
  const cleanEmail = params.email.trim().toLowerCase() || null;
  const cleanMobile = params.mobile.trim() || null;
  if (!cleanEmail && !cleanMobile) return null;

  const conditions = [];
  if (cleanEmail) conditions.push(eq(users.email, cleanEmail));
  if (cleanMobile) conditions.push(eq(users.mobile, cleanMobile));

  const [existing] = await db
    .select({ id: users.id, profileMetadata: users.profileMetadata })
    .from(users)
    .where(and(eq(users.tenantId, params.tenantId), isNull(users.deletedAt), or(...conditions)))
    .limit(1);

  if (existing) {
    if (params.dob?.trim()) {
      await db
        .update(users)
        .set({
          profileMetadata: {
            ...(existing.profileMetadata ?? {}),
            dob: params.dob.trim(),
          },
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id));
    }
    return existing.id;
  }

  const rawPwd = params.password.trim() || "Staff@123";
  const passwordHash = await bcrypt.hash(rawPwd, 12);
  const [created] = await db
    .insert(users)
    .values({
      tenantId: params.tenantId,
      accountType: "STAFF",
      status: "ACTIVE",
      fullName: params.fullName,
      email: cleanEmail,
      mobile: cleanMobile,
      passwordHash,
      defaultInstituteId: params.instituteId,
      mustChangePassword: false,
      profileMetadata: params.dob?.trim() ? { dob: params.dob.trim() } : {},
    })
    .returning({ id: users.id });

  return created.id;
}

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
    const linkedUserId = await ensureStaffUser({
      tenantId: ctx.tenantId,
      instituteId: d.instituteId,
      fullName: d.fullName,
      email: d.email,
      mobile: d.mobile,
      password: d.password,
      dob: d.dob,
    });

    const code = `EMP-${Date.now().toString().slice(-5)}`;
    const [emp] = await db
      .insert(employees)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        userId: linkedUserId,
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

  if (d.action === "UPDATE_STAFF_DOB") {
    const [emp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.id, d.employeeId), eq(employees.tenantId, ctx.tenantId)))
      .limit(1);
    if (!emp || !emp.userId) {
      return NextResponse.json({ error: "Staff login must be enabled first" }, { status: 400 });
    }
    const [u] = await db
      .select({ profileMetadata: users.profileMetadata })
      .from(users)
      .where(eq(users.id, emp.userId))
      .limit(1);
    await db
      .update(users)
      .set({
        profileMetadata: { ...(u?.profileMetadata ?? {}), dob: d.dob.trim() },
        updatedAt: new Date(),
      })
      .where(eq(users.id, emp.userId));
    return NextResponse.json({ success: true });
  }

  if (d.action === "TOGGLE_EMPLOYEE_STATUS") {
    const [updated] = await db
      .update(employees)
      .set({ status: d.status, updatedAt: new Date() })
      .where(and(eq(employees.id, d.employeeId), eq(employees.tenantId, ctx.tenantId)))
      .returning();
    if (!updated) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }
    return NextResponse.json({ employee: updated });
  }

  if (d.action === "ENABLE_PORTAL_LOGIN") {
    const [emp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.id, d.employeeId), eq(employees.tenantId, ctx.tenantId)))
      .limit(1);
    if (!emp) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }
    if (!d.email.trim() && !d.mobile.trim()) {
      return NextResponse.json(
        { error: "Provide email or mobile to enable portal login" },
        { status: 400 }
      );
    }
    const linkedUserId = await ensureStaffUser({
      tenantId: ctx.tenantId,
      instituteId: emp.instituteId,
      fullName: emp.fullName,
      email: d.email,
      mobile: d.mobile,
      password: d.password,
    });
    const [updated] = await db
      .update(employees)
      .set({ userId: linkedUserId, updatedAt: new Date() })
      .where(eq(employees.id, emp.id))
      .returning();
    return NextResponse.json({ employee: updated });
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
