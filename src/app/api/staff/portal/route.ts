import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { z } from "zod";
import { db } from "@/db";
import {
  employees,
  leaves,
  payrollRuns,
  payslips,
  staffAttendance,
  users,
} from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { formatPaise } from "@/lib/utils";
import { drawPremiumPdfHeader, getCollegeBranding } from "@/lib/pdf-branding";
import { isBirthdayToday } from "@/lib/birthday-pdf";
import { getInstituteCampusLocation, haversineDistanceMeters } from "@/lib/geo";

async function resolveEmployeeForStaff(tenantId: string, userId: string) {
  const [emp] = await db
    .select()
    .from(employees)
    .where(
      and(
        eq(employees.tenantId, tenantId),
        eq(employees.userId, userId),
        isNull(employees.deletedAt)
      )
    )
    .limit(1);
  return emp ?? null;
}

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const emp = await resolveEmployeeForStaff(ctx.tenantId, ctx.userId);
  const today = new Date().toISOString().slice(0, 10);

  const [todayAtt, recentAtt, myLeaves, mySlips, runs, userRow] = await Promise.all([
    db
      .select()
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.tenantId, ctx.tenantId),
          eq(staffAttendance.userId, ctx.userId),
          eq(staffAttendance.attendanceDate, today)
        )
      )
      .limit(1),
    db
      .select()
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.tenantId, ctx.tenantId),
          eq(staffAttendance.userId, ctx.userId)
        )
      )
      .orderBy(desc(staffAttendance.attendanceDate))
      .limit(31),
    db
      .select()
      .from(leaves)
      .where(
        and(
          eq(leaves.tenantId, ctx.tenantId),
          emp
            ? or(eq(leaves.userId, ctx.userId), eq(leaves.employeeId, emp.id))
            : eq(leaves.userId, ctx.userId),
          isNull(leaves.deletedAt)
        )
      )
      .orderBy(desc(leaves.createdAt)),
    emp
      ? db
          .select()
          .from(payslips)
          .where(and(eq(payslips.tenantId, ctx.tenantId), eq(payslips.employeeId, emp.id)))
          .orderBy(desc(payslips.createdAt))
      : Promise.resolve([]),
    db
      .select({ id: payrollRuns.id, monthYear: payrollRuns.monthYear })
      .from(payrollRuns)
      .where(eq(payrollRuns.tenantId, ctx.tenantId)),
    db
      .select({ fullName: users.fullName, profileMetadata: users.profileMetadata })
      .from(users)
      .where(eq(users.id, ctx.userId))
      .limit(1),
  ]);

  const runMap = new Map(runs.map((r) => [r.id, r.monthYear]));
  const salaryLedger = mySlips.map((s) => ({
    ...s,
    monthYear: runMap.get(s.payrollRunId) ?? "Payroll",
  }));

  if (req.nextUrl.searchParams.get("format") === "salary_pdf") {
    const branding = await getCollegeBranding(ctx.tenantId, emp?.instituteId ?? null);
    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let y = await drawPremiumPdfHeader(
      pdfDoc,
      page,
      branding,
      `STAFF SALARY LEDGER — ${ctx.fullName}`,
      emp ? `Employee Code: ${emp.employeeCode} | ${emp.designation}` : undefined
    );

    page.drawText("Month", { x: 40, y, size: 8.5, font: fontBold });
    page.drawText("Gross", { x: 120, y, size: 8.5, font: fontBold });
    page.drawText("PF+ESI+PT+TDS", { x: 205, y, size: 8.5, font: fontBold });
    page.drawText("LWP Days/Ded.", { x: 325, y, size: 8.5, font: fontBold });
    page.drawText("Net Salary", { x: 445, y, size: 8.5, font: fontBold });
    y -= 16;

    for (const s of salaryLedger) {
      if (y < 55) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 795;
      }
      const statDed = s.pfEmployeePaise + s.esiEmployeePaise + s.ptPaise + s.tds192Paise;
      page.drawText(s.monthYear, { x: 40, y, size: 8.5, font: fontRegular });
      page.drawText(formatPaise(s.grossPaise), { x: 120, y, size: 8.5, font: fontRegular });
      page.drawText(formatPaise(statDed), { x: 205, y, size: 8.5, font: fontRegular });
      page.drawText(`${s.lwpDays}d (${formatPaise(s.lwpDeductionPaise)})`, {
        x: 325,
        y,
        size: 8.5,
        font: fontRegular,
      });
      page.drawText(formatPaise(s.netPayPaise), { x: 445, y, size: 8.5, font: fontBold });
      y -= 18;
    }

    const bytes = await pdfDoc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="my-salary-ledger.pdf"`,
      },
    });
  }

  const staffDob = (userRow[0]?.profileMetadata as { dob?: string } | null)?.dob ?? null;
  const bday = isBirthdayToday(staffDob);
  const birthday = bday.isToday
    ? {
        isToday: true,
        todayStr: bday.todayStr,
        recipientName: emp?.fullName || userRow[0]?.fullName || ctx.fullName,
        subDetail: emp ? `${emp.designation} • ${emp.employeeCode}` : "College Staff",
        branding: await getCollegeBranding(ctx.tenantId, emp?.instituteId ?? null),
      }
    : { isToday: false };

  return NextResponse.json({
    today,
    todayAttendance: todayAtt[0] ?? null,
    recentAttendance: recentAtt,
    leaves: myLeaves,
    salaryLedger,
    employee: emp,
    birthday,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("PUNCH_IN"),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  }),
  z.object({
    action: z.literal("PUNCH_OUT"),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  }),
  z.object({
    action: z.literal("APPLY_LEAVE"),
    leaveType: z.enum(["CL", "EL", "ML", "DL", "LWP"]).default("CL"),
    fromDate: z.string().min(4),
    toDate: z.string().min(4),
    days: z.number().int().min(1).max(60),
    reason: z.string().min(2),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const emp = await resolveEmployeeForStaff(ctx.tenantId, ctx.userId);
  const today = new Date().toISOString().slice(0, 10);
  const d = parsed.data;

  if (d.action === "PUNCH_IN" || d.action === "PUNCH_OUT") {
    const campusLoc = await getInstituteCampusLocation(ctx.tenantId, emp?.instituteId ?? null);
    if (campusLoc) {
      if (d.latitude == null || d.longitude == null) {
        return NextResponse.json(
          {
            error: "Location permission is required to In/Out. Please enable GPS on your device.",
            code: "LOCATION_REQUIRED",
          },
          { status: 403 }
        );
      }
      const dist = haversineDistanceMeters(
        d.latitude,
        d.longitude,
        campusLoc.lat,
        campusLoc.lng
      );
      const allowed = campusLoc.radiusMeters ?? 1;
      if (dist > allowed) {
        return NextResponse.json(
          {
            error: "You are not in the College premise, unable to In/out.",
            code: "OUTSIDE_PREMISE",
            distanceMeters: Math.round(dist * 10) / 10,
            allowedRadiusMeters: allowed,
          },
          { status: 403 }
        );
      }
    }
  }

  if (d.action === "PUNCH_IN") {
    const [existing] = await db
      .select()
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.tenantId, ctx.tenantId),
          eq(staffAttendance.userId, ctx.userId),
          eq(staffAttendance.attendanceDate, today)
        )
      )
      .limit(1);

    if (existing?.inTime) {
      return NextResponse.json({ attendance: existing, message: "Already clocked IN today." });
    }

    const [row] = await db
      .insert(staffAttendance)
      .values({
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        employeeId: emp?.id ?? null,
        attendanceDate: today,
        inTime: new Date(),
        status: "PRESENT",
        createdBy: ctx.userId,
      })
      .onConflictDoUpdate({
        target: [staffAttendance.tenantId, staffAttendance.userId, staffAttendance.attendanceDate],
        set: { inTime: new Date(), status: "PRESENT", updatedAt: new Date() },
      })
      .returning();

    return NextResponse.json({ attendance: row });
  }

  if (d.action === "PUNCH_OUT") {
    const [existing] = await db
      .select()
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.tenantId, ctx.tenantId),
          eq(staffAttendance.userId, ctx.userId),
          eq(staffAttendance.attendanceDate, today)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Please Clock IN first before Clocking OUT." }, { status: 400 });
    }

    const [row] = await db
      .update(staffAttendance)
      .set({ outTime: new Date(), updatedAt: new Date() })
      .where(eq(staffAttendance.id, existing.id))
      .returning();

    return NextResponse.json({ attendance: row });
  }

  // APPLY_LEAVE
  const [leaveRow] = await db
    .insert(leaves)
    .values({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      employeeId: emp?.id ?? null,
      leaveType: d.leaveType,
      fromDate: d.fromDate,
      toDate: d.toDate,
      days: d.days,
      reason: d.reason,
      status: "PENDING",
      createdBy: ctx.userId,
    })
    .returning();

  return NextResponse.json({ leave: leaveRow });
}
