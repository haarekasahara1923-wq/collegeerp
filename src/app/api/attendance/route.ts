import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  assignments,
  attendanceRecords,
  courses,
  notices,
  students,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("attendance", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [records, assignmentList, noticeList, studentList, courseList] =
    await Promise.all([
      db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.tenantId, ctx.tenantId),
            isNull(attendanceRecords.deletedAt)
          )
        )
        .orderBy(desc(attendanceRecords.createdAt))
        .limit(200),
      db
        .select()
        .from(assignments)
        .where(and(eq(assignments.tenantId, ctx.tenantId), isNull(assignments.deletedAt)))
        .orderBy(desc(assignments.createdAt)),
      db
        .select()
        .from(notices)
        .where(and(eq(notices.tenantId, ctx.tenantId), isNull(notices.deletedAt)))
        .orderBy(desc(notices.createdAt)),
      db
        .select({
          id: students.id,
          fullName: students.fullName,
          enrollmentNumber: students.enrollmentNumber,
          instituteId: students.instituteId,
        })
        .from(students)
        .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt))),
      db
        .select({ id: courses.id, code: courses.code, name: courses.name })
        .from(courses)
        .where(and(eq(courses.tenantId, ctx.tenantId), isNull(courses.deletedAt))),
    ]);

  // Compute attendance percentage per student
  const stats = new Map<string, { total: number; present: number }>();
  for (const r of records) {
    const cur = stats.get(r.studentId) ?? { total: 0, present: 0 };
    cur.total += 1;
    if (r.status === "PRESENT" || r.status === "DUTY_LEAVE" || r.status === "MEDICAL_LEAVE") {
      cur.present += 1;
    }
    stats.set(r.studentId, cur);
  }

  const summary = studentList.map((s) => {
    const st = stats.get(s.id) ?? { total: 0, present: 0 };
    const pct = st.total > 0 ? Math.round((st.present / st.total) * 100) : 100;
    return {
      studentId: s.id,
      fullName: s.fullName,
      enrollmentNumber: s.enrollmentNumber,
      totalClasses: st.total,
      presentClasses: st.present,
      attendancePct: pct,
      examEligible: pct >= 75,
    };
  });

  return NextResponse.json({
    summary,
    assignments: assignmentList,
    notices: noticeList,
    students: studentList,
    courses: courseList,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("MARK_ATTENDANCE"),
    studentId: z.string().uuid(),
    courseId: z.string().uuid(),
    attendanceDate: z.string(),
    status: z.enum(["PRESENT", "ABSENT", "LATE", "MEDICAL_LEAVE", "DUTY_LEAVE"]),
  }),
  z.object({
    action: z.literal("CREATE_ASSIGNMENT"),
    instituteId: z.string().uuid(),
    courseId: z.string().uuid(),
    title: z.string().min(2),
    maxMarks: z.number().int().min(1).default(20),
  }),
  z.object({
    action: z.literal("POST_NOTICE"),
    title: z.string().min(2),
    body: z.string().min(2),
    targetAudience: z.enum(["ALL", "STUDENTS", "FACULTY", "PARENTS"]).default("ALL"),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("attendance", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.action === "MARK_ATTENDANCE") {
    const [student] = await db
      .select({ instituteId: students.instituteId })
      .from(students)
      .where(and(eq(students.id, d.studentId), eq(students.tenantId, ctx.tenantId)))
      .limit(1);
    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }
    const [rec] = await db
      .insert(attendanceRecords)
      .values({
        tenantId: ctx.tenantId,
        instituteId: student.instituteId,
        studentId: d.studentId,
        courseId: d.courseId,
        facultyUserId: ctx.userId,
        attendanceDate: d.attendanceDate,
        status: d.status,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ record: rec });
  }

  if (d.action === "CREATE_ASSIGNMENT") {
    const [item] = await db
      .insert(assignments)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        courseId: d.courseId,
        title: d.title,
        maxMarks: d.maxMarks,
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ assignment: item });
  }

  const [notice] = await db
    .insert(notices)
    .values({
      tenantId: ctx.tenantId,
      title: d.title,
      body: d.body,
      targetAudience: d.targetAudience,
      createdBy: ctx.userId,
    })
    .returning();
  return NextResponse.json({ notice });
}
