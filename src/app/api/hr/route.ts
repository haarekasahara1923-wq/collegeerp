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
import {
  getCommonStaffIds,
  getSalaryAdvances,
  saveSalaryAdvances,
  setEmployeeCommonStaff,
} from "@/lib/hr-extras";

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

  const [empList, runList, slipList, leaveList, instList, staffUsers, commonIds, advances] =
    await Promise.all([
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
      getCommonStaffIds(ctx.tenantId),
      getSalaryAdvances(ctx.tenantId),
    ]);

  const userMap = new Map(staffUsers.map((u) => [u.id, u]));
  const instMap = new Map(instList.map((i) => [i.id, i.name]));
  const commonSet = new Set(commonIds);

  const enrichedEmployees = empList.map((e) => {
    const linkedUser = e.userId ? userMap.get(e.userId) : undefined;
    const dob = (linkedUser?.profileMetadata as { dob?: string } | null)?.dob ?? null;
    const isCommonStaff = commonSet.has(e.id);
    const unadjustedAdvancePaise = advances
      .filter((a) => a.employeeId === e.id && a.status === "APPROVED" && !a.deductedInPayrollRunId)
      .reduce((sum, a) => sum + a.approvedAmountPaise, 0);
    return {
      ...e,
      loginEmail: linkedUser?.email ?? null,
      loginMobile: linkedUser?.mobile ?? null,
      hasPortalLogin: Boolean(linkedUser),
      dob,
      isCommonStaff,
      assignedCollegeName: isCommonStaff
        ? "Common Staff (All Colleges)"
        : instMap.get(e.instituteId) ?? "College",
      unadjustedAdvancePaise,
    };
  });

  const empNameMap = new Map(empList.map((e) => [e.id, e]));
  const enrichedPayslips = slipList.map((s) => {
    const emp = empNameMap.get(s.employeeId);
    const advanceDeductedPaise = advances
      .filter(
        (a) =>
          a.employeeId === s.employeeId &&
          a.status === "APPROVED" &&
          a.deductedInPayrollRunId === s.payrollRunId
      )
      .reduce((sum, a) => sum + a.approvedAmountPaise, 0);
    return {
      ...s,
      staffName: emp?.fullName ?? "Staff",
      employeeCode: emp?.employeeCode ?? "—",
      advanceDeductedPaise,
    };
  });

  return NextResponse.json({
    employees: enrichedEmployees,
    payrollRuns: runList,
    payslips: enrichedPayslips,
    leaves: leaveList,
    institutes: instList,
    salaryAdvances: advances,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_EMPLOYEE"),
    instituteId: z.string().optional().default(""),
    isCommonStaff: z.boolean().default(false),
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
    action: z.literal("REVIEW_ADVANCE"),
    advanceId: z.string().min(1),
    decision: z.enum(["APPROVED", "REJECTED"]),
    approvedAmountPaise: z.number().int().min(0).optional(),
    rejectionReason: z.string().optional().default(""),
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
    let targetInstId = d.instituteId;
    const isCommon = d.isCommonStaff || targetInstId === "COMMON" || !targetInstId;
    if (isCommon || !targetInstId) {
      const [firstInst] = await db
        .select({ id: institutes.id })
        .from(institutes)
        .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt)))
        .limit(1);
      if (!firstInst) {
        return NextResponse.json({ error: "No college/institute found" }, { status: 400 });
      }
      targetInstId = firstInst.id;
    }

    const linkedUserId = await ensureStaffUser({
      tenantId: ctx.tenantId,
      instituteId: targetInstId,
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
        instituteId: targetInstId,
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

    if (isCommon) {
      await setEmployeeCommonStaff(ctx.tenantId, emp.id, true);
    }

    return NextResponse.json({ employee: emp });
  }

  if (d.action === "REVIEW_ADVANCE") {
    const advances = await getSalaryAdvances(ctx.tenantId);
    const idx = advances.findIndex((a) => a.id === d.advanceId);
    if (idx === -1) {
      return NextResponse.json({ error: "Advance request not found" }, { status: 404 });
    }

    const current = advances[idx];
    const nextApproved =
      d.decision === "APPROVED"
        ? d.approvedAmountPaise ?? current.requestedAmountPaise
        : 0;

    advances[idx] = {
      ...current,
      status: d.decision,
      approvedAmountPaise: nextApproved,
      rejectionReason: d.decision === "REJECTED" ? d.rejectionReason || "Rejected" : null,
      reviewedBy: ctx.userId,
      reviewedAt: new Date().toISOString(),
    };

    await saveSalaryAdvances(ctx.tenantId, advances);
    return NextResponse.json({ advance: advances[idx] });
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

  const allAdvances = await getSalaryAdvances(ctx.tenantId);

  let totalGross = 0;
  let totalDeductions = 0;
  let totalNet = 0;
  const adjustedAdvanceIds: string[] = [];

  const computed = activeEmployees.map((emp) => {
    const slip = computeEmployeePayslip(emp, statCfg);
    const lwpDays = allStaffAtt.filter(
      (a) =>
        (a.employeeId === emp.id || (emp.userId && a.userId === emp.userId)) &&
        (a.status === "LWP" || a.status === "ABSENT")
    ).length;
    const lwpDeductionPaise = lwpDays > 0 ? Math.round((slip.grossPaise / 30) * lwpDays) : 0;
    const netAfterLwp = Math.max(0, slip.netPayPaise - lwpDeductionPaise);

    const empPendingAdvs = allAdvances.filter(
      (a) =>
        a.employeeId === emp.id &&
        a.status === "APPROVED" &&
        !a.deductedInPayrollRunId
    );
    const advanceDeductionPaise = empPendingAdvs.reduce(
      (sum, a) => sum + a.approvedAmountPaise,
      0
    );
    for (const a of empPendingAdvs) {
      adjustedAdvanceIds.push(a.id);
    }

    const finalNetPaise = Math.max(0, netAfterLwp - advanceDeductionPaise);

    totalGross += slip.grossPaise;
    totalDeductions += slip.totalDeductionsPaise + lwpDeductionPaise + advanceDeductionPaise;
    totalNet += finalNetPaise;
    return { emp, slip, lwpDays, lwpDeductionPaise, advanceDeductionPaise, netAfterLwp: finalNetPaise };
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

  if (adjustedAdvanceIds.length > 0) {
    const adjustedSet = new Set(adjustedAdvanceIds);
    const updatedAdvs = allAdvances.map((a) =>
      adjustedSet.has(a.id) ? { ...a, deductedInPayrollRunId: run.id } : a
    );
    await saveSalaryAdvances(ctx.tenantId, updatedAdvs);
  }

  return NextResponse.json({ payrollRun: run, payslipCount: computed.length });
}
