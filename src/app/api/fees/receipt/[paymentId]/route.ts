import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { feePayments, institutes, students, tenants } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { generateBrandedPdf } from "@/lib/pdf";
import { formatDate, formatPaise } from "@/lib/utils";
import { env } from "@/lib/env";

export async function GET(
  _req: NextRequest,
  { params }: { params: { paymentId: string } }
) {
  let ctx;
  try {
    ctx = await requirePermission("fees", "view");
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

  const [student] = await db
    .select({ fullName: students.fullName, enrollmentNumber: students.enrollmentNumber })
    .from(students)
    .where(eq(students.id, payment.studentId))
    .limit(1);

  const pdfBytes = await generateBrandedPdf({
    institutionName: `${inst?.name ?? ""} (${tenant?.name ?? "CollegeOS"})`,
    title: "OFFICIAL FEE RECEIPT",
    subtitle: `Receipt No: ${payment.receiptNumber} • Date: ${formatDate(payment.paidAt)}`,
    lines: [
      { label: "Student Name", value: student?.fullName ?? "Student" },
      { label: "Enrollment No", value: student?.enrollmentNumber ?? "—" },
      { label: "Amount Paid", value: formatPaise(payment.amountPaise) },
      { label: "Payment Mode", value: payment.mode },
      { label: "Transaction Ref", value: payment.razorpayPaymentId || "Offline / Desk" },
      { label: "Status", value: payment.status },
    ],
    qrVerifyUrl: `${env.NEXT_PUBLIC_APP_URL}/verify/receipt-${payment.receiptNumber}`,
    footerNote: "Computer generated fee receipt. Valid with QR verification.",
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="receipt-${payment.receiptNumber.replace(/\//g, "-")}.pdf"`,
    },
  });
}
