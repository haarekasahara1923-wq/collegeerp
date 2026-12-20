import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { exams, results, students, tenants } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { generateBrandedPdf } from "@/lib/pdf";
import { env } from "@/lib/env";

export async function GET(
  _req: NextRequest,
  { params }: { params: { resultId: string } }
) {
  let ctx;
  try {
    ctx = await requirePermission("results", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [resRow] = await db
    .select()
    .from(results)
    .where(and(eq(results.id, params.resultId), eq(results.tenantId, ctx.tenantId)))
    .limit(1);

  if (!resRow) {
    return NextResponse.json({ error: "Result not found" }, { status: 404 });
  }

  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const [student] = await db
    .select({ fullName: students.fullName, enrollmentNumber: students.enrollmentNumber })
    .from(students)
    .where(eq(students.id, resRow.studentId))
    .limit(1);

  const [exam] = await db
    .select({ name: exams.name })
    .from(exams)
    .where(eq(exams.id, resRow.examId))
    .limit(1);

  const pdfBytes = await generateBrandedPdf({
    institutionName: tenant?.name ?? "CollegeOS",
    title: "STATEMENT OF MARKS / GRADE CARD",
    subtitle: `Exam: ${exam?.name ?? "Semester Exam"} • Semester ${resRow.semesterNumber}`,
    lines: [
      { label: "Student Name", value: student?.fullName ?? "Student" },
      { label: "Enrollment No", value: student?.enrollmentNumber ?? "—" },
      { label: "Total Credits", value: String(resRow.totalCredits) },
      { label: "Earned Credits", value: String(resRow.earnedCredits) },
      { label: "SGPA", value: (resRow.sgpaX100 / 100).toFixed(2) },
      { label: "CGPA", value: (resRow.cgpaX100 / 100).toFixed(2) },
      { label: "Result Status", value: resRow.resultStatus },
    ],
    qrVerifyUrl: `${env.NEXT_PUBLIC_APP_URL}/verify/${resRow.verifyToken}`,
    footerNote: "Tamper-evident QR verified marksheet issued via CollegeOS.",
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="marksheet-${resRow.id.slice(0, 8)}.pdf"`,
    },
  });
}
