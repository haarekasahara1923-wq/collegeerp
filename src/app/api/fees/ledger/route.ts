import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import { feeLedgerEntries, students, tenants } from "@/db/schema";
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
  const reqStudentId = req.nextUrl.searchParams.get("studentId");

  let student;
  if (isStudentOrGuardian) {
    const [st] = await db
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
    student = st;
  } else {
    if (!hasPermission(ctx.accountType, ctx.permissions, "fees", "view")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!reqStudentId) {
      return NextResponse.json({ error: "studentId is required" }, { status: 400 });
    }
    const [st] = await db
      .select()
      .from(students)
      .where(
        and(
          eq(students.id, reqStudentId),
          eq(students.tenantId, ctx.tenantId),
          isNull(students.deletedAt)
        )
      )
      .limit(1);
    student = st;
  }

  if (!student) {
    return NextResponse.json({ error: "Student record not found" }, { status: 404 });
  }

  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const entries = await db
    .select()
    .from(feeLedgerEntries)
    .where(
      and(
        eq(feeLedgerEntries.tenantId, ctx.tenantId),
        eq(feeLedgerEntries.studentId, student.id),
        isNull(feeLedgerEntries.deletedAt)
      )
    )
    .orderBy(asc(feeLedgerEntries.createdAt));

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let y = 795;
  page.drawText(tenant?.name ?? "CollegeOS", {
    x: 45,
    y,
    size: 14,
    font: fontBold,
    color: rgb(0.11, 0.25, 0.56),
  });
  y -= 20;
  page.drawText(
    `STUDENT FEE LEDGER — ${student.fullName} (${student.enrollmentNumber})`,
    { x: 45, y, size: 11, font: fontBold }
  );
  y -= 28;

  page.drawText("Date", { x: 45, y, size: 9, font: fontBold });
  page.drawText("Type", { x: 115, y, size: 9, font: fontBold });
  page.drawText("Debit", { x: 185, y, size: 9, font: fontBold });
  page.drawText("Credit", { x: 255, y, size: 9, font: fontBold });
  page.drawText("Balance", { x: 325, y, size: 9, font: fontBold });
  page.drawText("Narration", { x: 405, y, size: 9, font: fontBold });
  y -= 18;

  for (const e of entries) {
    if (y < 60) break;
    page.drawText(formatDate(e.createdAt), { x: 45, y, size: 8.5, font: fontRegular });
    page.drawText(e.entryType, { x: 115, y, size: 8.5, font: fontRegular });
    page.drawText(formatPaise(e.debitPaise), { x: 185, y, size: 8.5, font: fontRegular });
    page.drawText(formatPaise(e.creditPaise), { x: 255, y, size: 8.5, font: fontRegular });
    page.drawText(formatPaise(e.runningBalancePaise), {
      x: 325,
      y,
      size: 8.5,
      font: fontBold,
    });
    page.drawText(e.narration.slice(0, 34), { x: 405, y, size: 8, font: fontRegular });
    y -= 18;
  }

  const bytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="fee-ledger-${student.enrollmentNumber.replace(
        /\//g,
        "-"
      )}.pdf"`,
    },
  });
}
