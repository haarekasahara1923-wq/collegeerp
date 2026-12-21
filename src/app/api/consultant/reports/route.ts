import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import {
  commissionLedgerEntries,
  consultants,
  programs,
  students,
  tenants,
  users,
} from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { formatDate, formatPaise } from "@/lib/utils";

async function resolveConsultantForUser(tenantId: string, userId: string) {
  const [u] = await db
    .select({ email: users.email, mobile: users.mobile })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const conditions = [eq(consultants.userId, userId)];
  if (u?.email) conditions.push(eq(consultants.email, u.email));
  if (u?.mobile) conditions.push(eq(consultants.phone, u.mobile));

  const [consultant] = await db
    .select()
    .from(consultants)
    .where(and(eq(consultants.tenantId, tenantId), or(...conditions), isNull(consultants.deletedAt)))
    .limit(1);

  return consultant ?? null;
}

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (ctx.accountType !== "CONSULTANT") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const consultant = await resolveConsultantForUser(ctx.tenantId, ctx.userId);
  if (!consultant) {
    return NextResponse.json({ error: "Consultant profile not linked" }, { status: 404 });
  }

  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const type = req.nextUrl.searchParams.get("type") || "ledger";
  const programId = req.nextUrl.searchParams.get("programId") || "";

  const pdfDoc = await PDFDocument.create();
  let page = pdfDoc.addPage([595.28, 841.89]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  if (type === "students") {
    const refStudents = await db
      .select()
      .from(students)
      .where(
        and(
          eq(students.tenantId, ctx.tenantId),
          eq(students.consultantId, consultant.id),
          programId ? eq(students.programId, programId) : undefined,
          isNull(students.deletedAt)
        )
      );

    const progList = await db
      .select({ id: programs.id, name: programs.name })
      .from(programs)
      .where(eq(programs.tenantId, ctx.tenantId));
    const progMap = new Map(progList.map((p) => [p.id, p.name]));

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
      page.drawText(
        `REFERRED STUDENTS (COURSE-WISE) — ${consultant.name} (${consultant.referralCode})`,
        { x: 40, y, size: 10, font: fontBold }
      );
      y -= 24;
      page.drawText("Course / Program", { x: 40, y, size: 8.5, font: fontBold });
      page.drawText("Enrollment No.", { x: 180, y, size: 8.5, font: fontBold });
      page.drawText("Student Name", { x: 285, y, size: 8.5, font: fontBold });
      page.drawText("Mobile", { x: 410, y, size: 8.5, font: fontBold });
      page.drawText("Status", { x: 495, y, size: 8.5, font: fontBold });
      y -= 16;
    };

    drawHeader();
    for (const s of refStudents) {
      if (y < 55) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = 795;
        drawHeader();
      }
      page.drawText((progMap.get(s.programId) ?? "Program").slice(0, 24), { x: 40, y, size: 8, font: fontRegular });
      page.drawText(s.enrollmentNumber, { x: 180, y, size: 8, font: fontRegular });
      page.drawText(s.fullName.slice(0, 22), { x: 285, y, size: 8, font: fontRegular });
      page.drawText(s.mobile, { x: 410, y, size: 8, font: fontRegular });
      page.drawText(s.lifecycleStatus, { x: 495, y, size: 8, font: fontBold });
      y -= 16;
    }

    const bytes = await pdfDoc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="referred-students-${consultant.referralCode}.pdf"`,
      },
    });
  }

  // Default: My Commission Ledger PDF
  const entries = await db
    .select()
    .from(commissionLedgerEntries)
    .where(
      and(
        eq(commissionLedgerEntries.tenantId, ctx.tenantId),
        eq(commissionLedgerEntries.consultantId, consultant.id)
      )
    )
    .orderBy(desc(commissionLedgerEntries.createdAt));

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
    page.drawText(
      `MY COMMISSION LEDGER — ${consultant.name} (${consultant.referralCode})`,
      { x: 40, y, size: 10, font: fontBold }
    );
    y -= 24;
    page.drawText("Date", { x: 40, y, size: 8.5, font: fontBold });
    page.drawText("Type", { x: 110, y, size: 8.5, font: fontBold });
    page.drawText("Amount", { x: 195, y, size: 8.5, font: fontBold });
    page.drawText("Balance", { x: 275, y, size: 8.5, font: fontBold });
    page.drawText("Status", { x: 355, y, size: 8.5, font: fontBold });
    page.drawText("Narration", { x: 420, y, size: 8.5, font: fontBold });
    y -= 16;
  };

  drawHeader();
  for (const e of entries) {
    if (y < 55) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = 795;
      drawHeader();
    }
    page.drawText(formatDate(e.createdAt), { x: 40, y, size: 8, font: fontRegular });
    page.drawText(e.entryType, { x: 110, y, size: 8, font: fontRegular });
    page.drawText(formatPaise(e.amountPaise), { x: 195, y, size: 8, font: fontRegular });
    page.drawText(formatPaise(e.runningBalancePaise), { x: 275, y, size: 8, font: fontBold });
    page.drawText(e.status, { x: 355, y, size: 8, font: fontRegular });
    page.drawText(e.narration.slice(0, 32), { x: 420, y, size: 7.5, font: fontRegular });
    y -= 16;
  }

  const bytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="my-commission-ledger-${consultant.referralCode}.pdf"`,
    },
  });
}
