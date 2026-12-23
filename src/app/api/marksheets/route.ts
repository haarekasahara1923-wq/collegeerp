import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { students, universityMarksheets } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { evaluateStudentNoDues } from "@/lib/no-dues";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("results", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [list, studentList] = await Promise.all([
    db
      .select({
        id: universityMarksheets.id,
        studentId: universityMarksheets.studentId,
        enrollmentNumber: universityMarksheets.enrollmentNumber,
        studentName: universityMarksheets.studentName,
        semesterLabel: universityMarksheets.semesterLabel,
        receivingDate: universityMarksheets.receivingDate,
        deliveredDate: universityMarksheets.deliveredDate,
        deliveredToName: universityMarksheets.deliveredToName,
        deliveredToMobile: universityMarksheets.deliveredToMobile,
        fileName: universityMarksheets.fileName,
        fileMimeType: universityMarksheets.fileMimeType,
        createdAt: universityMarksheets.createdAt,
      })
      .from(universityMarksheets)
      .where(
        and(
          eq(universityMarksheets.tenantId, ctx.tenantId),
          isNull(universityMarksheets.deletedAt)
        )
      )
      .orderBy(desc(universityMarksheets.createdAt)),
    db
      .select({
        id: students.id,
        enrollmentNumber: students.enrollmentNumber,
        fullName: students.fullName,
        mobile: students.mobile,
      })
      .from(students)
      .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt))),
  ]);

  return NextResponse.json({ marksheets: list, students: studentList });
}

const createSchema = z.object({
  studentId: z.string().uuid(),
  semesterLabel: z.string().min(1).default("Sem 1"),
  receivingDate: z.string().optional().default(""),
  deliveredDate: z.string().optional().default(""),
  deliveredToName: z.string().optional().default(""),
  deliveredToMobile: z.string().optional().default(""),
  fileName: z.string().optional(),
  fileMimeType: z.string().optional(),
  fileDataUrl: z.string().optional(),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("results", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  const [st] = await db
    .select()
    .from(students)
    .where(and(eq(students.id, d.studentId), eq(students.tenantId, ctx.tenantId)))
    .limit(1);

  if (!st) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  if (d.deliveredDate || d.deliveredToName) {
    const noDues = await evaluateStudentNoDues(ctx.tenantId, st.id);
    if (!noDues?.noDuesCertificateId) {
      return NextResponse.json(
        {
          error: "Please clear the dues first! No Dues Certificate must be generated before delivering this marksheet.",
          code: "NO_DUES_REQUIRED",
          duesList: noDues?.duesList ?? [],
        },
        { status: 403 }
      );
    }
  }

  const [created] = await db
    .insert(universityMarksheets)
    .values({
      tenantId: ctx.tenantId,
      studentId: st.id,
      enrollmentNumber: st.enrollmentNumber,
      studentName: st.fullName,
      semesterLabel: d.semesterLabel,
      receivingDate: d.receivingDate || new Date().toISOString().slice(0, 10),
      deliveredDate: d.deliveredDate || null,
      deliveredToName: d.deliveredToName || null,
      deliveredToMobile: d.deliveredToMobile || null,
      fileName: d.fileName || null,
      fileMimeType: d.fileMimeType || null,
      fileDataUrl: d.fileDataUrl || null,
      createdBy: ctx.userId,
    })
    .returning({
      id: universityMarksheets.id,
      studentId: universityMarksheets.studentId,
      enrollmentNumber: universityMarksheets.enrollmentNumber,
      studentName: universityMarksheets.studentName,
    });

  return NextResponse.json({ marksheet: created });
}

const patchSchema = z.object({
  id: z.string().uuid(),
  receivingDate: z.string().optional(),
  deliveredDate: z.string().optional(),
  deliveredToName: z.string().optional(),
  deliveredToMobile: z.string().optional(),
  fileName: z.string().optional(),
  fileMimeType: z.string().optional(),
  fileDataUrl: z.string().optional(),
});

export async function PATCH(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("results", "edit");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.deliveredDate || d.deliveredToName) {
    const [existingMs] = await db
      .select({ studentId: universityMarksheets.studentId })
      .from(universityMarksheets)
      .where(
        and(
          eq(universityMarksheets.id, d.id),
          eq(universityMarksheets.tenantId, ctx.tenantId)
        )
      )
      .limit(1);
    if (existingMs) {
      const noDues = await evaluateStudentNoDues(ctx.tenantId, existingMs.studentId);
      if (!noDues?.noDuesCertificateId) {
        return NextResponse.json(
          {
            error: "Please clear the dues first! No Dues Certificate must be generated before delivering this marksheet.",
            code: "NO_DUES_REQUIRED",
            duesList: noDues?.duesList ?? [],
          },
          { status: 403 }
        );
      }
    }
  }

  const [updated] = await db
    .update(universityMarksheets)
    .set({
      ...(d.receivingDate !== undefined ? { receivingDate: d.receivingDate || null } : {}),
      ...(d.deliveredDate !== undefined ? { deliveredDate: d.deliveredDate || null } : {}),
      ...(d.deliveredToName !== undefined ? { deliveredToName: d.deliveredToName || null } : {}),
      ...(d.deliveredToMobile !== undefined ? { deliveredToMobile: d.deliveredToMobile || null } : {}),
      ...(d.fileName !== undefined ? { fileName: d.fileName } : {}),
      ...(d.fileMimeType !== undefined ? { fileMimeType: d.fileMimeType } : {}),
      ...(d.fileDataUrl !== undefined ? { fileDataUrl: d.fileDataUrl } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(universityMarksheets.id, d.id),
        eq(universityMarksheets.tenantId, ctx.tenantId)
      )
    )
    .returning({ id: universityMarksheets.id });

  if (!updated) {
    return NextResponse.json({ error: "Marksheet not found" }, { status: 404 });
  }

  return NextResponse.json({ marksheet: updated });
}
