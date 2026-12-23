import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { studentCertificates, students } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import {
  evaluateStudentNoDues,
  generateNoDuesCertificatePdf,
} from "@/lib/no-dues";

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

  const evaluation = await evaluateStudentNoDues(ctx.tenantId, student.id);
  if (!evaluation) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  if (!evaluation.allDuesCleared) {
    return NextResponse.json(
      {
        error: "Dues are pending. No Dues Certificate cannot be generated.",
        duesList: evaluation.duesList,
      },
      { status: 403 }
    );
  }

  const [existingCert] = await db
    .select()
    .from(studentCertificates)
    .where(
      and(
        eq(studentCertificates.tenantId, ctx.tenantId),
        eq(studentCertificates.studentId, student.id),
        eq(studentCertificates.certificateType, "NO_DUES"),
        isNull(studentCertificates.deletedAt)
      )
    )
    .limit(1);

  if (!existingCert && !isAdminOrStaff) {
    return NextResponse.json(
      { error: "No Dues Certificate has not been generated/published yet." },
      { status: 403 }
    );
  }

  let serialNumber = existingCert?.serialNumber ?? "";
  let verifyToken = existingCert?.verifyToken ?? "";

  if (!existingCert && isAdminOrStaff) {
    serialNumber = `NODUES-${Date.now().toString().slice(-6)}`;
    verifyToken = crypto.randomBytes(16).toString("hex");
    await db.insert(studentCertificates).values({
      tenantId: ctx.tenantId,
      studentId: student.id,
      certificateType: "NO_DUES",
      serialNumber,
      verifyToken,
      createdBy: ctx.userId,
    });
  }

  const pdfBytes = await generateNoDuesCertificatePdf({
    tenantId: ctx.tenantId,
    evaluation,
    serialNumber: serialNumber || "NODUES",
    verifyToken: verifyToken || student.id,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="NO-DUES-${evaluation.enrollmentNumber.replace(/\//g, "-")}.pdf"`,
    },
  });
}
