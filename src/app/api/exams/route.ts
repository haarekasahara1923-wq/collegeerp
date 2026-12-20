import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { courses, exams, institutes, marks, programs, results, students } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { computeCourseGrade, computeSgpaCgpa } from "@/lib/engines/grading";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("exams", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [examList, resultList, instList, progList, courseList, studentList] =
    await Promise.all([
      db
        .select()
        .from(exams)
        .where(and(eq(exams.tenantId, ctx.tenantId), isNull(exams.deletedAt)))
        .orderBy(desc(exams.createdAt)),
      db
        .select()
        .from(results)
        .where(and(eq(results.tenantId, ctx.tenantId), isNull(results.deletedAt)))
        .orderBy(desc(results.publishedAt)),
      db
        .select({ id: institutes.id, name: institutes.name })
        .from(institutes)
        .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
      db
        .select({ id: programs.id, name: programs.name })
        .from(programs)
        .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
      db
        .select({ id: courses.id, code: courses.code, name: courses.name, credits: courses.credits })
        .from(courses)
        .where(and(eq(courses.tenantId, ctx.tenantId), isNull(courses.deletedAt))),
      db
        .select({ id: students.id, fullName: students.fullName, enrollmentNumber: students.enrollmentNumber })
        .from(students)
        .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt))),
    ]);

  return NextResponse.json({
    exams: examList,
    results: resultList,
    institutes: instList,
    programs: progList,
    courses: courseList,
    students: studentList,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_EXAM"),
    instituteId: z.string().uuid(),
    programId: z.string().uuid(),
    semesterNumber: z.number().int().min(1).max(12).default(1),
    examType: z.string().default("END_SEM"),
    name: z.string().min(2),
  }),
  z.object({
    action: z.literal("ENTER_MARKS"),
    examId: z.string().uuid(),
    studentId: z.string().uuid(),
    courseId: z.string().uuid(),
    internalMarks: z.number().int().min(0).max(100),
    externalMarks: z.number().int().min(0).max(100),
    isAbsent: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("PROCESS_RESULTS"),
    examId: z.string().uuid(),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("exams", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;

  if (d.action === "CREATE_EXAM") {
    const [exam] = await db
      .insert(exams)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        programId: d.programId,
        semesterNumber: d.semesterNumber,
        examType: d.examType,
        name: d.name,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ exam });
  }

  if (d.action === "ENTER_MARKS") {
    const total = d.internalMarks + d.externalMarks;
    const grade = computeCourseGrade(total, 100, d.isAbsent);

    const [markRow] = await db
      .insert(marks)
      .values({
        tenantId: ctx.tenantId,
        examId: d.examId,
        studentId: d.studentId,
        courseId: d.courseId,
        internalMarks: d.internalMarks,
        externalMarks: d.externalMarks,
        totalMarks: total,
        gradeLetter: grade.gradeLetter,
        gradePoint: grade.gradePoint,
        isAbsent: d.isAbsent,
        createdBy: ctx.userId,
      })
      .onConflictDoUpdate({
        target: [marks.examId, marks.studentId, marks.courseId],
        set: {
          internalMarks: d.internalMarks,
          externalMarks: d.externalMarks,
          totalMarks: total,
          gradeLetter: grade.gradeLetter,
          gradePoint: grade.gradePoint,
          isAbsent: d.isAbsent,
          updatedAt: new Date(),
        },
      })
      .returning();

    return NextResponse.json({ mark: markRow });
  }

  // PROCESS_RESULTS
  const [exam] = await db
    .select()
    .from(exams)
    .where(and(eq(exams.id, d.examId), eq(exams.tenantId, ctx.tenantId)))
    .limit(1);

  if (!exam) {
    return NextResponse.json({ error: "Exam not found" }, { status: 404 });
  }

  const examMarks = await db
    .select()
    .from(marks)
    .where(and(eq(marks.examId, exam.id), eq(marks.tenantId, ctx.tenantId)));

  const courseRows = await db
    .select({ id: courses.id, credits: courses.credits })
    .from(courses)
    .where(eq(courses.tenantId, ctx.tenantId));
  const creditMap = new Map(courseRows.map((c) => [c.id, c.credits]));

  const byStudent = new Map<string, typeof examMarks>();
  for (const m of examMarks) {
    const arr = byStudent.get(m.studentId) ?? [];
    arr.push(m);
    byStudent.set(m.studentId, arr);
  }

  const published = [];
  for (const [studentId, studentMarks] of Array.from(byStudent.entries())) {
    const calc = computeSgpaCgpa(
      studentMarks.map((m) => ({
        credits: creditMap.get(m.courseId) ?? 4,
        gradePoint: m.gradePoint,
        passed: m.gradePoint > 0 && !m.isAbsent,
      }))
    );

    const verifyToken = crypto.randomBytes(16).toString("hex");
    const [resRow] = await db
      .insert(results)
      .values({
        tenantId: ctx.tenantId,
        examId: exam.id,
        studentId,
        semesterNumber: exam.semesterNumber,
        totalCredits: calc.totalCredits,
        earnedCredits: calc.earnedCredits,
        sgpaX100: Math.round(calc.sgpa * 100),
        cgpaX100: Math.round(calc.cgpa * 100),
        resultStatus: calc.resultStatus,
        verifyToken,
        createdBy: ctx.userId,
      })
      .onConflictDoUpdate({
        target: [results.examId, results.studentId],
        set: {
          totalCredits: calc.totalCredits,
          earnedCredits: calc.earnedCredits,
          sgpaX100: Math.round(calc.sgpa * 100),
          cgpaX100: Math.round(calc.cgpa * 100),
          resultStatus: calc.resultStatus,
          publishedAt: new Date(),
        },
      })
      .returning();
    published.push(resRow);
  }

  await db
    .update(exams)
    .set({ status: "PUBLISHED", updatedAt: new Date() })
    .where(eq(exams.id, exam.id));

  return NextResponse.json({ results: published });
}
