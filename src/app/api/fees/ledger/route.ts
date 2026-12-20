import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import { feeLedgerEntries, institutes, programs, students, tenants } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { hasPermission } from "@/lib/rbac";
import { formatDate, formatPaise } from "@/lib/utils";

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isStudentOrGuardian =
    ctx.accountType === "STUDENT" || ctx.accountType === "GUARDIAN";
  const reqStudentId = req.nextUrl.searchParams.get("studentId") || "";
  const reqInstituteId = req.nextUrl.searchParams.get("instituteId") || "";
  const reqProgramId = req.nextUrl.searchParams.get("programId") || "";
  const reqQuery = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();

  let matchedStudents: Array<typeof students.$inferSelect> = [];

  if (isStudentOrGuardian) {
    matchedStudents = await db
      .select()
      .from(students)
      .where(
        and(
          eq(students.tenantId, ctx.tenantId),
          eq(students.userId, ctx.userId),
          isNull(students.deletedAt)
        )
      )
      .limit(1);
  } else {
    if (!hasPermission(ctx.accountType, ctx.permissions, "fees", "view")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const allStudents = await db
      .select()
      .from(students)
      .where(
        and(
          eq(students.tenantId, ctx.tenantId),
          isNull(students.deletedAt),
          reqInstituteId ? eq(students.instituteId, reqInstituteId) : undefined,
          reqProgramId ? eq(students.programId, reqProgramId) : undefined,
          reqStudentId ? eq(students.id, reqStudentId) : undefined
        )
      );

    matchedStudents = reqQuery
      ? allStudents.filter(
          (s) =>
            s.fullName.toLowerCase().includes(reqQuery) ||
            s.enrollmentNumber.toLowerCase().includes(reqQuery) ||
            s.mobile.toLowerCase().includes(reqQuery)
        )
      : allStudents;
  }

  if (matchedStudents.length === 0) {
    return NextResponse.json({ error: "No matching student records found" }, { status: 404 });
  }

  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const [instRow] = reqInstituteId
    ? await db
        .select({ name: institutes.name })
        .from(institutes)
        .where(eq(institutes.id, reqInstituteId))
        .limit(1)
    : [null];

  const [progRow] = reqProgramId
    ? await db
        .select({ name: programs.name })
        .from(programs)
        .where(eq(programs.id, reqProgramId))
        .limit(1)
    : [null];

  const studentIds = matchedStudents.map((s) => s.id);
  const studentMap = new Map(matchedStudents.map((s) => [s.id, s]));

  const entries = await db
    .select()
    .from(feeLedgerEntries)
    .where(
      and(
        eq(feeLedgerEntries.tenantId, ctx.tenantId),
        inArray(feeLedgerEntries.studentId, studentIds),
        isNull(feeLedgerEntries.deletedAt)
      )
    )
    .orderBy(asc(feeLedgerEntries.createdAt));

  const pdfDoc = await PDFDocument.create();
  let page = pdfDoc.addPage([595.28, 841.89]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let subtitle = "CONSOLIDATED FEE LEDGER";
  if (matchedStudents.length === 1) {
    const st = matchedStudents[0];
    subtitle = `STUDENT FEE LEDGER — ${st.fullName} (${st.enrollmentNumber} | ${st.mobile})`;
  } else if (progRow) {
    subtitle = `COURSE-WISE FEE LEDGER — ${progRow.name}${instRow ? ` (${instRow.name})` : ""}`;
  } else if (instRow) {
    subtitle = `COLLEGE FEE LEDGER — ${instRow.name}`;
  }

  let y = 795;
  const drawHeader = () => {
    page.drawText(tenant?.name ?? "CollegeOS", {
      x: 40,
      y,
      size: 13,
      font: fontBold,
      color: rgb(0.11, 0.25, 0.56),
    });
    y -= 18;
    page.drawText(subtitle.slice(0, 82), { x: 40, y, size: 10, font: fontBold });
    y -= 24;
    page.drawText("Date", { x: 40, y, size: 8.5, font: fontBold });
    page.drawText("Student", { x: 100, y, size: 8.5, font: fontBold });
    page.drawText("Type", { x: 205, y, size: 8.5, font: fontBold });
    page.drawText("Debit", { x: 260, y, size: 8.5, font: fontBold });
    page.drawText("Credit", { x: 325, y, size: 8.5, font: fontBold });
    page.drawText("Balance", { x: 390, y, size: 8.5, font: fontBold });
    page.drawText("Narration", { x: 455, y, size: 8.5, font: fontBold });
    y -= 16;
  };

  drawHeader();

  for (const e of entries) {
    if (y < 55) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = 795;
      drawHeader();
    }
    const st = studentMap.get(e.studentId);
    page.drawText(formatDate(e.createdAt), { x: 40, y, size: 8, font: fontRegular });
    page.drawText((st?.fullName ?? "Student").slice(0, 18), { x: 100, y, size: 8, font: fontRegular });
    page.drawText(e.entryType, { x: 205, y, size: 8, font: fontRegular });
    page.drawText(formatPaise(e.debitPaise), { x: 260, y, size: 8, font: fontRegular });
    page.drawText(formatPaise(e.creditPaise), { x: 325, y, size: 8, font: fontRegular });
    page.drawText(formatPaise(e.runningBalancePaise), { x: 390, y, size: 8, font: fontBold });
    page.drawText(e.narration.slice(0, 26), { x: 455, y, size: 7.5, font: fontRegular });
    y -= 16;
  }

  const bytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="fee-ledger-${Date.now().toString().slice(-6)}.pdf"`,
    },
  });
}
