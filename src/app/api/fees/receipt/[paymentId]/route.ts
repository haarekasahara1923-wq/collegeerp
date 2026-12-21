import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { db } from "@/db";
import { feeDemands, feePayments, students } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { hasPermission } from "@/lib/rbac";
import { formatDate, formatPaise } from "@/lib/utils";
import { env } from "@/lib/env";
import { embedDataUrlImage, getCollegeBranding } from "@/lib/pdf-branding";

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

  const branding = await getCollegeBranding(ctx.tenantId, payment.instituteId);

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
  const logoImg = await embedDataUrlImage(pdfDoc, branding.logoUrl);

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
      y: topY - 46,
      width: 525,
      height: 56,
      color: rgb(0.95, 0.97, 1),
    });

    page.drawRectangle({
      x: 35,
      y: topY + 7,
      width: 525,
      height: 3,
      color: rgb(0.09, 0.22, 0.5),
    });

    let textX = 46;
    if (logoImg) {
      page.drawImage(logoImg, { x: 44, y: topY - 40, width: 38, height: 38 });
      textX = 90;
    }

    page.drawText(branding.name.slice(0, 58), {
      x: textX,
      y: topY - 10,
      size: 11.5,
      font: fontBold,
      color: rgb(0.08, 0.2, 0.48),
    });

    const subBranding = [
      branding.regNo ? `Reg: ${branding.regNo}` : "",
      branding.addressLine,
      branding.phone ? `Ph: ${branding.phone}` : "",
      branding.email ? branding.email : "",
    ]
      .filter(Boolean)
      .join(" | ");

    if (subBranding) {
      page.drawText(subBranding.slice(0, 88), {
        x: textX,
        y: topY - 22,
        size: 7,
        font: fontRegular,
        color: rgb(0.32, 0.37, 0.45),
      });
    }

    page.drawText(`FEE RECEIPT — ${copyLabel}`, {
      x: textX,
      y: topY - 36,
      size: 9.5,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.12),
    });

    page.drawText(`Receipt: ${payment.receiptNumber} | Date: ${formatDate(payment.paidAt)}`, {
      x: 335,
      y: topY - 36,
      size: 8,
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
