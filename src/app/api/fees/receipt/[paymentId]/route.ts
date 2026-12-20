import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { db } from "@/db";
import { feeDemands, feePayments, institutes, students, tenants } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { hasPermission } from "@/lib/rbac";
import { formatDate, formatPaise } from "@/lib/utils";
import { env } from "@/lib/env";

export async function GET(
  req: NextRequest,
  { params }: { params: { paymentId: string } }
) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [payment] = await db
    .select()
    .from(feePayments)
    .where(
      and(
        eq(feePayments.id, params.paymentId),
        eq(feePayments.tenantId, ctx.tenantId)
      )
    )
    .limit(1);

  if (!payment) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const isStudentOrGuardian =
    ctx.accountType === "STUDENT" || ctx.accountType === "GUARDIAN";

  const [student] = await db
    .select()
    .from(students)
    .where(eq(students.id, payment.studentId))
    .limit(1);

  if (isStudentOrGuardian) {
    if (!student || student.userId !== ctx.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else if (!hasPermission(ctx.accountType, ctx.permissions, "fees", "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [demand] = await db
    .select()
    .from(feeDemands)
    .where(eq(feeDemands.id, payment.demandId))
    .limit(1);

  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const [inst] = await db
    .select({ name: institutes.name })
    .from(institutes)
    .where(eq(institutes.id, payment.instituteId))
    .limit(1);

  const netPayable = demand
    ? Math.max(0, demand.totalAmountPaise - demand.concessionPaise)
    : payment.amountPaise;
  const totalPaidSoFar = demand?.paidAmountPaise ?? payment.amountPaise;
  const remainingFee = Math.max(0, netPayable - totalPaidSoFar);

  const copyParam = req.nextUrl.searchParams.get("copy");
  const studentOnly = isStudentOrGuardian || copyParam === "student";

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const qrDataUrl = await QRCode.toDataURL(
    `${env.NEXT_PUBLIC_APP_URL}/verify/receipt-${payment.receiptNumber}`,
    { width: 110, margin: 1 }
  );
  const qrImg = await pdfDoc.embedPng(Buffer.from(qrDataUrl.split(",")[1], "base64"));

  function drawReceiptBlock(topY: number, copyLabel: string) {
    page.drawRectangle({
      x: 35,
      y: topY - 355,
      width: 525,
      height: 365,
      borderColor: rgb(0.75, 0.78, 0.85),
      borderWidth: 1,
    });

    page.drawRectangle({
      x: 35,
      y: topY - 35,
      width: 525,
      height: 45,
      color: rgb(0.94, 0.96, 1),
    });

    page.drawText(`${inst?.name ?? ""} (${tenant?.name ?? "CollegeOS"})`, {
      x: 48,
      y: topY - 12,
      size: 12,
      font: fontBold,
      color: rgb(0.11, 0.25, 0.56),
    });

    page.drawText(`FEE RECEIPT — ${copyLabel}`, {
      x: 48,
      y: topY - 28,
      size: 10,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.12),
    });

    page.drawText(`Receipt: ${payment.receiptNumber} | Date: ${formatDate(payment.paidAt)}`, {
      x: 330,
      y: topY - 28,
      size: 8.5,
      font: fontRegular,
    });

    const rows: Array<[string, string]> = [
      ["Student Name", student?.fullName ?? "Student"],
      ["Enrollment No.", student?.enrollmentNumber ?? "—"],
      ["Semester", `Semester ${demand?.semesterNumber ?? 1}`],
      ["Net Payable Fee", formatPaise(netPayable)],
      ["Deposited Fee (This Receipt)", `${formatPaise(payment.amountPaise)} (${payment.mode})`],
      ["Total Deposited So Far", formatPaise(totalPaidSoFar)],
      ["Remaining Balance Fee", formatPaise(remainingFee)],
      ["Payment Status", demand?.status ?? payment.status],
    ];

    let rowY = topY - 62;
    for (const [label, value] of rows) {
      page.drawText(`${label}:`, { x: 48, y: rowY, size: 9.5, font: fontBold });
      page.drawText(value, { x: 215, y: rowY, size: 9.5, font: fontRegular });
      rowY -= 24;
    }

    page.drawImage(qrImg, { x: 465, y: topY - 335, width: 75, height: 75 });
    page.drawText("Authorised Signatory", {
      x: 48,
      y: topY - 335,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.4, 0.45, 0.5),
    });
  }

  if (studentOnly) {
    drawReceiptBlock(800, "STUDENT COPY");
  } else {
    // Upper half = Office Copy, Lower half = Student Copy on same A4 page
    drawReceiptBlock(812, "OFFICE COPY");
    page.drawLine({
      start: { x: 35, y: 422 },
      end: { x: 560, y: 422 },
      thickness: 1,
      dashArray: [5, 5],
      color: rgb(0.5, 0.5, 0.5),
    });
    drawReceiptBlock(396, "STUDENT COPY");
  }

  const pdfBytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="receipt-${payment.receiptNumber.replace(
        /\//g,
        "-"
      )}.pdf"`,
    },
  });
}
