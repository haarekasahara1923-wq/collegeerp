import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { employees, programs, students, users } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { getCollegeBranding } from "@/lib/pdf-branding";
import { generateBirthdayWishPdf, getTodayIstDateString } from "@/lib/birthday-pdf";

export async function GET() {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const todayStr = getTodayIstDateString();

  if (ctx.accountType === "STUDENT" || ctx.accountType === "GUARDIAN") {
    const [student] = await db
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

    if (!student) {
      return NextResponse.json({ error: "Student record not found" }, { status: 404 });
    }

    const [branding, [prog]] = await Promise.all([
      getCollegeBranding(ctx.tenantId, student.instituteId),
      db
        .select({ name: programs.name })
        .from(programs)
        .where(eq(programs.id, student.programId))
        .limit(1),
    ]);

    const docs = (student.documentsJson ?? {}) as Record<string, { dataUrl?: string }>;
    const pdfBytes = await generateBirthdayWishPdf({
      branding,
      recipientName: student.fullName,
      roleLabel: "Dear Student",
      subDetail: `${prog?.name ?? "Program"} (Sem ${student.currentSemester}) • Enroll: ${student.enrollmentNumber}`,
      todayStr,
      photoDataUrl: docs["Photo"]?.dataUrl ?? null,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="birthday-wish-${student.enrollmentNumber.replace(/\//g, "-")}.pdf"`,
      },
    });
  }

  // Staff / Other logged-in user
  const [[emp], [userRow]] = await Promise.all([
    db
      .select()
      .from(employees)
      .where(
        and(
          eq(employees.tenantId, ctx.tenantId),
          eq(employees.userId, ctx.userId),
          isNull(employees.deletedAt)
        )
      )
      .limit(1),
    db
      .select({ fullName: users.fullName })
      .from(users)
      .where(eq(users.id, ctx.userId))
      .limit(1),
  ]);

  const branding = await getCollegeBranding(ctx.tenantId, emp?.instituteId ?? null);
  const recipientName = emp?.fullName || userRow?.fullName || ctx.fullName;
  const pdfBytes = await generateBirthdayWishPdf({
    branding,
    recipientName,
    roleLabel: "Dear Staff Member",
    subDetail: emp ? `${emp.designation} • ${emp.employeeCode}` : "College Staff",
    todayStr,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="birthday-wish-card.pdf"`,
    },
  });
}
