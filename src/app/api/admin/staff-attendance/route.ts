import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { z } from "zod";
import { db } from "@/db";
import { employees, leaves, staffAttendance, tenants, users } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";

function getDatesInRange(fromStr: string, toStr: string): string[] {
  const res: string[] = [];
  const start = new Date(fromStr);
  const end = new Date(toStr);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [fromStr];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 60) {
    res.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return res;
}

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("hr_payroll", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const date = req.nextUrl.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const userIdFilter = req.nextUrl.searchParams.get("userId") || "";
  const format = (req.nextUrl.searchParams.get("format") || "json").toLowerCase();
  const monthPrefix = date.slice(0, 7);

  const [staffUsers, empList, allAttendance, leaveList, tenantRow] = await Promise.all([
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        mobile: users.mobile,
      })
      .from(users)
      .where(
        and(
          eq(users.tenantId, ctx.tenantId),
          eq(users.accountType, "STAFF"),
          isNull(users.deletedAt)
        )
      ),
    db
      .select()
      .from(employees)
      .where(and(eq(employees.tenantId, ctx.tenantId), isNull(employees.deletedAt))),
    db
      .select()
      .from(staffAttendance)
      .where(and(eq(staffAttendance.tenantId, ctx.tenantId), isNull(staffAttendance.deletedAt))),
    db
      .select()
      .from(leaves)
      .where(and(eq(leaves.tenantId, ctx.tenantId), isNull(leaves.deletedAt)))
      .orderBy(desc(leaves.createdAt)),
    db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, ctx.tenantId)).limit(1),
  ]);

  const empByUserId = new Map(empList.filter((e) => e.userId).map((e) => [e.userId!, e]));
  const staffMap = new Map(staffUsers.map((u) => [u.id, u]));

  const filteredStaff = userIdFilter
    ? staffUsers.filter((s) => s.id === userIdFilter)
    : staffUsers;

  const dailyRows = filteredStaff.map((s) => {
    const rec = allAttendance.find((a) => a.userId === s.id && a.attendanceDate === date);
    const monthRecs = allAttendance.filter(
      (a) => a.userId === s.id && a.attendanceDate.startsWith(monthPrefix)
    );
    const presentDays = monthRecs.filter((a) => a.status === "PRESENT").length;
    const approvedLeaveDays = monthRecs.filter((a) => a.status === "APPROVED_LEAVE").length;
    const lwpDays = monthRecs.filter((a) => a.status === "LWP" || a.status === "ABSENT").length;

    const emp = empByUserId.get(s.id);
    return {
      userId: s.id,
      fullName: s.fullName,
      designation: emp?.designation ?? "Staff",
      employeeCode: emp?.employeeCode ?? "—",
      date,
      inTime: rec?.inTime ? new Date(rec.inTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—",
      outTime: rec?.outTime ? new Date(rec.outTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—",
      status: rec?.status ?? "NOT_MARKED",
      presentDays,
      approvedLeaveDays,
      lwpDays,
    };
  });

  if (format === "pdf") {
    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let y = 795;
    const drawHeader = () => {
      page.drawText(tenantRow[0]?.name ?? "CollegeOS", {
        x: 40,
        y,
        size: 13,
        font: fontBold,
        color: rgb(0.11, 0.25, 0.56),
      });
      y -= 18;
      page.drawText(
        `STAFF ATTENDANCE & LEAVE REPORT — Date: ${date} (Month: ${monthPrefix})`,
        { x: 40, y, size: 10, font: fontBold }
      );
      y -= 24;
      page.drawText("Staff Name", { x: 40, y, size: 8, font: fontBold });
      page.drawText("In Time", { x: 190, y, size: 8, font: fontBold });
      page.drawText("Out Time", { x: 255, y, size: 8, font: fontBold });
      page.drawText("Day Status", { x: 320, y, size: 8, font: fontBold });
      page.drawText("P / Leave / LWP (Month)", { x: 430, y, size: 8, font: fontBold });
      y -= 16;
    };

    drawHeader();
    for (const r of dailyRows) {
      if (y < 55) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 795;
        drawHeader();
      }
      page.drawText(`${r.fullName} (${r.designation})`.slice(0, 28), { x: 40, y, size: 8, font: fontRegular });
      page.drawText(r.inTime, { x: 190, y, size: 8, font: fontRegular });
      page.drawText(r.outTime, { x: 255, y, size: 8, font: fontRegular });
      page.drawText(r.status, { x: 320, y, size: 8, font: fontBold });
      page.drawText(`${r.presentDays}P / ${r.approvedLeaveDays}L / ${r.lwpDays} LWP`, {
        x: 430,
        y,
        size: 8,
        font: fontRegular,
      });
      y -= 16;
    }

    const bytes = await pdfDoc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="staff-attendance-${date}.pdf"`,
      },
    });
  }

  const enrichedLeaves = leaveList.map((l) => ({
    ...l,
    staffName: l.userId ? staffMap.get(l.userId)?.fullName ?? "Staff" : "Employee",
  }));

  return NextResponse.json({
    date,
    staffList: staffUsers,
    dailyRows,
    leaves: enrichedLeaves,
  });
}

const reviewSchema = z.object({
  action: z.literal("REVIEW_LEAVE"),
  leaveId: z.string().uuid(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z.string().optional().default(""),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("hr_payroll", "approve");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const [leaveRow] = await db
    .select()
    .from(leaves)
    .where(and(eq(leaves.id, parsed.data.leaveId), eq(leaves.tenantId, ctx.tenantId)))
    .limit(1);

  if (!leaveRow) {
    return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
  }

  await db
    .update(leaves)
    .set({
      status: parsed.data.decision,
      rejectionReason: parsed.data.decision === "REJECTED" ? parsed.data.rejectionReason : null,
      reviewedBy: ctx.userId,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(leaves.id, leaveRow.id));

  if (leaveRow.userId) {
    const dates = getDatesInRange(leaveRow.fromDate, leaveRow.toDate);
    for (const dt of dates) {
      const [existingAtt] = await db
        .select()
        .from(staffAttendance)
        .where(
          and(
            eq(staffAttendance.tenantId, ctx.tenantId),
            eq(staffAttendance.userId, leaveRow.userId),
            eq(staffAttendance.attendanceDate, dt)
          )
        )
        .limit(1);

      if (parsed.data.decision === "APPROVED") {
        await db
          .insert(staffAttendance)
          .values({
            tenantId: ctx.tenantId,
            userId: leaveRow.userId,
            employeeId: leaveRow.employeeId,
            attendanceDate: dt,
            status: "APPROVED_LEAVE",
            notes: `Approved ${leaveRow.leaveType}: ${leaveRow.reason ?? ""}`,
            createdBy: ctx.userId,
          })
          .onConflictDoUpdate({
            target: [staffAttendance.tenantId, staffAttendance.userId, staffAttendance.attendanceDate],
            set: { status: "APPROVED_LEAVE", updatedAt: new Date() },
          });
      } else if (!existingAtt?.inTime) {
        // Rejected leave and staff did not punch IN -> automatically marked LWP (Leave Without Pay)
        await db
          .insert(staffAttendance)
          .values({
            tenantId: ctx.tenantId,
            userId: leaveRow.userId,
            employeeId: leaveRow.employeeId,
            attendanceDate: dt,
            status: "LWP",
            notes: `Rejected Leave (LWP): ${parsed.data.rejectionReason || "Absent"}`,
            createdBy: ctx.userId,
          })
          .onConflictDoUpdate({
            target: [staffAttendance.tenantId, staffAttendance.userId, staffAttendance.attendanceDate],
            set: { status: "LWP", updatedAt: new Date() },
          });
      }
    }
  }

  return NextResponse.json({ success: true });
}
