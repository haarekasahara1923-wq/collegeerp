import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  academicCalendarEvents,
  academicYears,
  courses,
  departments,
  institutes,
  programs,
  sections,
  timetableSlots,
  users,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("academics", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [
    instList,
    deptList,
    progList,
    courseList,
    sectionList,
    yearList,
    eventList,
    slotList,
    facultyList,
  ] = await Promise.all([
    db
      .select()
      .from(institutes)
      .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
    db
      .select()
      .from(departments)
      .where(and(eq(departments.tenantId, ctx.tenantId), isNull(departments.deletedAt))),
    db
      .select()
      .from(programs)
      .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
    db
      .select()
      .from(courses)
      .where(and(eq(courses.tenantId, ctx.tenantId), isNull(courses.deletedAt))),
    db
      .select()
      .from(sections)
      .where(and(eq(sections.tenantId, ctx.tenantId), isNull(sections.deletedAt))),
    db
      .select()
      .from(academicYears)
      .where(and(eq(academicYears.tenantId, ctx.tenantId), isNull(academicYears.deletedAt))),
    db
      .select()
      .from(academicCalendarEvents)
      .where(
        and(
          eq(academicCalendarEvents.tenantId, ctx.tenantId),
          isNull(academicCalendarEvents.deletedAt)
        )
      ),
    db
      .select()
      .from(timetableSlots)
      .where(and(eq(timetableSlots.tenantId, ctx.tenantId), isNull(timetableSlots.deletedAt))),
    db
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(
        and(
          eq(users.tenantId, ctx.tenantId),
          eq(users.accountType, "STAFF"),
          isNull(users.deletedAt)
        )
      ),
  ]);

  return NextResponse.json({
    institutes: instList,
    departments: deptList,
    programs: progList,
    courses: courseList,
    sections: sectionList,
    academicYears: yearList,
    calendarEvents: eventList,
    timetableSlots: slotList,
    faculty: facultyList,
  });
}

const createSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("DEPARTMENT"),
    instituteId: z.string().uuid(),
    code: z.string().min(2).max(32),
    name: z.string().min(2).max(160),
  }),
  z.object({
    entity: z.literal("PROGRAM"),
    instituteId: z.string().uuid(),
    departmentId: z.string().uuid().optional(),
    code: z.string().min(2).max(32),
    name: z.string().min(2).max(160),
    degreeLevel: z.enum(["UG", "PG", "DIPLOMA", "PHD", "CERTIFICATE"]),
    durationYears: z.number().int().min(1).max(6),
    totalSemesters: z.number().int().min(1).max(12),
    minCreditsRequired: z.number().int().min(10).max(300),
    standardFeePaise: z.number().int().min(0).default(0),
    nepMultipleExit: z.boolean().default(true),
  }),
  z.object({
    entity: z.literal("COURSE"),
    instituteId: z.string().uuid(),
    programId: z.string().uuid().optional(),
    semesterNumber: z.number().int().min(1).max(12),
    code: z.string().min(2).max(32),
    name: z.string().min(2).max(200),
    courseType: z.enum([
      "CORE",
      "DSE",
      "GE",
      "SEC",
      "AECC",
      "VAC",
      "OPEN_ELECTIVE",
      "MULTIDISCIPLINARY",
      "VOCATIONAL",
      "INTERNSHIP",
      "PROJECT",
    ]),
    credits: z.number().int().min(0).max(20),
    internalMaxMarks: z.number().int().min(0).max(200).default(30),
    externalMaxMarks: z.number().int().min(0).max(200).default(70),
    minPassMarks: z.number().int().min(0).max(100).default(40),
  }),
  z.object({
    entity: z.literal("SECTION"),
    instituteId: z.string().uuid(),
    programId: z.string().uuid(),
    semesterNumber: z.number().int().min(1).max(12),
    name: z.string().min(1).max(32),
    capacity: z.number().int().min(1).max(500).default(60),
  }),
  z.object({
    entity: z.literal("TIMETABLE_SLOT"),
    instituteId: z.string().uuid(),
    sectionId: z.string().uuid(),
    courseId: z.string().uuid(),
    facultyUserId: z.string().uuid(),
    dayOfWeek: z.number().int().min(1).max(6),
    periodNumber: z.number().int().min(1).max(12),
    startTime: z.string().min(3),
    endTime: z.string().min(3),
    roomNumber: z.string().min(1).max(32),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("academics", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;

  if (d.entity === "DEPARTMENT") {
    const [row] = await db
      .insert(departments)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        code: d.code.toUpperCase(),
        name: d.name,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ created: row });
  }

  if (d.entity === "PROGRAM") {
    const [row] = await db
      .insert(programs)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        departmentId: d.departmentId ?? null,
        code: d.code.toUpperCase(),
        name: d.name,
        degreeLevel: d.degreeLevel,
        durationYears: d.durationYears,
        totalSemesters: d.totalSemesters,
        minCreditsRequired: d.minCreditsRequired,
        standardFeePaise: d.standardFeePaise,
        nepMultipleExit: d.nepMultipleExit,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ created: row });
  }

  if (d.entity === "COURSE") {
    const [row] = await db
      .insert(courses)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        programId: d.programId ?? null,
        semesterNumber: d.semesterNumber,
        code: d.code.toUpperCase(),
        name: d.name,
        courseType: d.courseType,
        credits: d.credits,
        internalMaxMarks: d.internalMaxMarks,
        externalMaxMarks: d.externalMaxMarks,
        minPassMarks: d.minPassMarks,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ created: row });
  }

  if (d.entity === "SECTION") {
    const [row] = await db
      .insert(sections)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        programId: d.programId,
        semesterNumber: d.semesterNumber,
        name: d.name,
        capacity: d.capacity,
        createdBy: ctx.userId,
      })
      .returning();
    return NextResponse.json({ created: row });
  }

  // Timetable clash detection (faculty, room, or section at same day + period)
  const existingSlots = await db
    .select()
    .from(timetableSlots)
    .where(
      and(
        eq(timetableSlots.tenantId, ctx.tenantId),
        eq(timetableSlots.instituteId, d.instituteId),
        eq(timetableSlots.dayOfWeek, d.dayOfWeek),
        eq(timetableSlots.periodNumber, d.periodNumber),
        isNull(timetableSlots.deletedAt)
      )
    );

  const facultyClash = existingSlots.some((s) => s.facultyUserId === d.facultyUserId);
  if (facultyClash) {
    return NextResponse.json(
      { error: "Faculty clash: selected faculty is already scheduled in this period." },
      { status: 409 }
    );
  }
  const roomClash = existingSlots.some(
    (s) => s.roomNumber.toLowerCase() === d.roomNumber.toLowerCase()
  );
  if (roomClash) {
    return NextResponse.json(
      { error: "Room clash: selected room is already occupied in this period." },
      { status: 409 }
    );
  }
  const sectionClash = existingSlots.some((s) => s.sectionId === d.sectionId);
  if (sectionClash) {
    return NextResponse.json(
      { error: "Section clash: section already has a class in this period." },
      { status: 409 }
    );
  }

  const [slot] = await db
    .insert(timetableSlots)
    .values({
      tenantId: ctx.tenantId,
      instituteId: d.instituteId,
      sectionId: d.sectionId,
      courseId: d.courseId,
      facultyUserId: d.facultyUserId,
      dayOfWeek: d.dayOfWeek,
      periodNumber: d.periodNumber,
      startTime: d.startTime,
      endTime: d.endTime,
      roomNumber: d.roomNumber,
      createdBy: ctx.userId,
    })
    .returning();

  return NextResponse.json({ created: slot });
}
