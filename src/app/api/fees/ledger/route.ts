import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import {
  feeDemands,
  feeLedgerEntries,
  institutes,
  programs,
  students,
  tenants,
} from "@/db/schema";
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
  const reqCategory = (req.nextUrl.searchParams.get("category") || "").toUpperCase();
  const scholarshipOnly = req.nextUrl.searchParams.get("scholarshipOnly") === "true";
  const reportType = req.nextUrl.searchParams.get("reportType") || "ledger";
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

    matchedStudents = allStudents.filter((s) => {
      const cat = (s.category || "GENERAL").toUpperCase();
      if (reqCategory === "SC_ST" && cat !== "SC" && cat !== "ST") return false;
      if (reqCategory && reqCategory !== "SC_ST" && cat !== reqCategory) return false;
      if (reqQuery) {
        const hit =
          s.fullName.toLowerCase().includes(reqQuery) ||
          s.enrollmentNumber.toLowerCase().includes(reqQuery) ||
          s.mobile.toLowerCase().includes(reqQuery);
        if (!hit) return false;
      }
      return true;
    });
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

  // Caste-wise & Course-wise Student Fee & Scholarship Summary PDF
  if (reportType === "summary" && !isStudentOrGuardian) {
    const demands = await db
      .select()
      .from(feeDemands)
      .where(
        and(
          eq(feeDemands.tenantId, ctx.tenantId),
          inArray(feeDemands.studentId, studentIds),
          isNull(feeDemands.deletedAt)
        )
      );

    const progList = await db
      .select({ id: programs.id, name: programs.name })
      .from(programs)
      .where(eq(programs.tenantId, ctx.tenantId));
    const progNameMap = new Map(progList.map((p) => [p.id, p.name]));

    const aggByStudent = new Map<
      string,
      { total: number; scholarship: number; waiver: number; paid: number; remaining: number }
    >();

    for (const d of demands) {
      const cur = aggByStudent.get(d.studentId) ?? {
        total: 0,
        scholarship: 0,
        waiver: 0,
        paid: 0,
        remaining: 0,
      };
      const net = Math.max(0, d.totalAmountPaise - d.concessionPaise);
      cur.total += d.totalAmountPaise;
      cur.scholarship += d.scholarshipPaise;
      cur.waiver += d.waiverPaise;
      cur.paid += d.paidAmountPaise;
      cur.remaining += Math.max(0, net - d.paidAmountPaise);
      aggByStudent.set(d.studentId, cur);
    }

    const rows = matchedStudents.filter((s) => {
      if (!scholarshipOnly) return true;
      return (aggByStudent.get(s.id)?.scholarship ?? 0) > 0;
    });

    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let y = 795;
    const drawHeader = () => {
      page.drawText(tenant?.name ?? "CollegeOS", {
        x: 35,
        y,
        size: 13,
        font: fontBold,
        color: rgb(0.11, 0.25, 0.56),
      });
      y -= 18;
      page.drawText(
        `CASTE-WISE & COURSE-WISE FEE / SCHOLARSHIP REPORT (${rows.length} Students)${
          reqCategory ? ` — ${reqCategory}` : ""
        }${progRow ? ` — ${progRow.name}` : ""}${instRow ? ` — ${instRow.name}` : ""}`.slice(0, 88),
        { x: 35, y, size: 9.5, font: fontBold }
      );
      y -= 24;
      page.drawText("Student (Enroll)", { x: 35, y, size: 8, font: fontBold });
      page.drawText("Course", { x: 160, y, size: 8, font: fontBold });
      page.drawText("Caste", { x: 245, y, size: 8, font: fontBold });
      page.drawText("Total Fee", { x: 295, y, size: 8, font: fontBold });
      page.drawText("Scholarship", { x: 365, y, size: 8, font: fontBold });
      page.drawText("Paid", { x: 435, y, size: 8, font: fontBold });
      page.drawText("Remaining", { x: 495, y, size: 8, font: fontBold });
      y -= 15;
    };

    drawHeader();

    for (const s of rows) {
      if (y < 55) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 795;
        drawHeader();
      }
      const agg = aggByStudent.get(s.id) ?? {
        total: 0,
        scholarship: 0,
        waiver: 0,
        paid: 0,
        remaining: 0,
      };
      page.drawText(`${s.fullName.slice(0, 16)} (${s.enrollmentNumber})`.slice(0, 26), {
        x: 35,
        y,
        size: 7.5,
        font: fontRegular,
      });
      page.drawText((progNameMap.get(s.programId) ?? "—").slice(0, 16), {
        x: 160,
        y,
        size: 7.5,
        font: fontRegular,
      });
      page.drawText((s.category || "GENERAL").toUpperCase(), {
        x: 245,
        y,
        size: 7.5,
        font: fontBold,
      });
      page.drawText(formatPaise(agg.total), { x: 295, y, size: 7.5, font: fontRegular });
      page.drawText(formatPaise(agg.scholarship), { x: 365, y, size: 7.5, font: fontRegular });
      page.drawText(formatPaise(agg.paid), { x: 435, y, size: 7.5, font: fontRegular });
      page.drawText(formatPaise(agg.remaining), { x: 495, y, size: 7.5, font: fontBold });
      y -= 16;
    }

    const bytes = await pdfDoc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="caste-fee-report-${Date.now()
          .toString()
          .slice(-6)}.pdf"`,
      },
    });
  }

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
