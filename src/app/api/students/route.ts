import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { consultants, institutes, programs, students, universityMarksheets } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { encryptSensitive, maskAadhaar } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("students", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [studentList, instList, progList, consultantList, marksheetList] = await Promise.all([
    db
      .select()
      .from(students)
      .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt)))
      .orderBy(desc(students.createdAt)),
    db
      .select({ id: institutes.id, name: institutes.name, shortName: institutes.shortName })
      .from(institutes)
      .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
    db
      .select({
        id: programs.id,
        name: programs.name,
        code: programs.code,
        instituteId: programs.instituteId,
      })
      .from(programs)
      .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
    db
      .select({ id: consultants.id, name: consultants.name, phone: consultants.phone })
      .from(consultants)
      .where(and(eq(consultants.tenantId, ctx.tenantId), isNull(consultants.deletedAt))),
    db
      .select({
        id: universityMarksheets.id,
        studentId: universityMarksheets.studentId,
        semesterLabel: universityMarksheets.semesterLabel,
        fileName: universityMarksheets.fileName,
      })
      .from(universityMarksheets)
      .where(
        and(
          eq(universityMarksheets.tenantId, ctx.tenantId),
          isNull(universityMarksheets.deletedAt)
        )
      ),
  ]);

  return NextResponse.json({
    students: studentList,
    institutes: instList,
    programs: progList,
    consultants: consultantList,
    marksheets: marksheetList,
  });
}

const createStudentSchema = z.object({
  instituteId: z.string().uuid(),
  programId: z.string().uuid(),
  currentSemester: z.number().int().min(1).max(12).default(1),
  fullName: z.string().min(2).max(160),
  mobile: z.string().regex(/^[6-9]\d{9}$/),
  email: z.string().email().optional().or(z.literal("")),
  dob: z.string().optional(),
  gender: z.string().optional(),
  category: z.string().optional().default("GENERAL"),
  abcId: z.string().optional(),
  aadhaar: z.string().optional(),
  guardianName: z.string().optional(),
  guardianMobile: z.string().optional(),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("students", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  const enrollNo = `ENR/${new Date().getFullYear().toString().slice(-2)}/${Math.floor(
    100000 + Math.random() * 900000
  )}`;

  const [created] = await db
    .insert(students)
    .values({
      tenantId: ctx.tenantId,
      instituteId: d.instituteId,
      programId: d.programId,
      currentSemester: d.currentSemester,
      enrollmentNumber: enrollNo,
      fullName: d.fullName,
      mobile: d.mobile,
      email: d.email ? d.email.toLowerCase() : null,
      dob: d.dob || null,
      gender: d.gender || null,
      category: d.category,
      abcId: d.abcId || null,
      aadhaarEncrypted: d.aadhaar ? encryptSensitive(d.aadhaar) : null,
      aadhaarMasked: d.aadhaar ? maskAadhaar(d.aadhaar) : null,
      guardianName: d.guardianName || null,
      guardianMobile: d.guardianMobile || null,
      lifecycleStatus: "ACTIVE",
      createdBy: ctx.userId,
    })
    .returning();

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "STUDENT_CREATED",
    entityType: "student",
    entityId: created.id,
    newValues: { enrollmentNumber: enrollNo, fullName: created.fullName },
  });

  return NextResponse.json({ student: created });
}
