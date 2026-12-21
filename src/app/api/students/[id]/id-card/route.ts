import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { programs, students } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { getCollegeBranding } from "@/lib/pdf-branding";
import { generateStudentIdCardPdf } from "@/lib/id-card-pdf";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [student] = await db
    .select()
    .from(students)
    .where(
      and(
        eq(students.id, params.id),
        eq(students.tenantId, ctx.tenantId),
        isNull(students.deletedAt)
      )
    )
    .limit(1);

  if (!student) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const isAdminOrStaff = ctx.accountType === "SUPER_ADMIN" || ctx.accountType === "STAFF";
  const isOwnStudent = student.userId === ctx.userId;
  if (!isAdminOrStaff && !isOwnStudent) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [branding, [prog]] = await Promise.all([
    getCollegeBranding(ctx.tenantId, student.instituteId),
    db
      .select({ name: programs.name })
      .from(programs)
      .where(eq(programs.id, student.programId))
      .limit(1),
  ]);

  const docs = (student.documentsJson ?? {}) as Record<
    string,
    { name?: string; mimeType?: string; dataUrl?: string }
  >;
  const photoDataUrl = docs["Photo"]?.dataUrl ?? null;

  const pdfBytes = await generateStudentIdCardPdf({
    branding,
    studentName: student.fullName,
    fatherName: student.fatherName || "—",
    enrollmentNumber: student.enrollmentNumber,
    programName: `${prog?.name ?? "Program"} (Sem ${student.currentSemester})`,
    academicSession: student.academicSession || "",
    photoDataUrl,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="ID-CARD-${student.enrollmentNumber.replace(/\//g, "-")}.pdf"`,
    },
  });
}
