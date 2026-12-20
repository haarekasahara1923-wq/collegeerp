import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  applications,
  consultants,
  institutes,
  leads,
  programs,
  seatMatrix,
  students,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { generateMeritAllocation } from "@/lib/engines/merit";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("admissions", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [leadList, appList, matrixList, instList, progList, consultantList] =
    await Promise.all([
      db
        .select()
        .from(leads)
        .where(and(eq(leads.tenantId, ctx.tenantId), isNull(leads.deletedAt)))
        .orderBy(desc(leads.createdAt)),
      db
        .select()
        .from(applications)
        .where(and(eq(applications.tenantId, ctx.tenantId), isNull(applications.deletedAt)))
        .orderBy(desc(applications.createdAt)),
      db
        .select()
        .from(seatMatrix)
        .where(and(eq(seatMatrix.tenantId, ctx.tenantId), isNull(seatMatrix.deletedAt))),
      db
        .select({ id: institutes.id, name: institutes.name })
        .from(institutes)
        .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
      db
        .select({ id: programs.id, name: programs.name, instituteId: programs.instituteId })
        .from(programs)
        .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
      db
        .select({ id: consultants.id, name: consultants.name, referralCode: consultants.referralCode })
        .from(consultants)
        .where(and(eq(consultants.tenantId, ctx.tenantId), isNull(consultants.deletedAt))),
    ]);

  return NextResponse.json({
    leads: leadList,
    applications: appList,
    seatMatrix: matrixList,
    institutes: instList,
    programs: progList,
    consultants: consultantList,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_LEAD"),
    instituteId: z.string().uuid(),
    programId: z.string().uuid().optional(),
    consultantId: z.string().uuid().optional(),
    fullName: z.string().min(2),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    email: z.string().email().optional().or(z.literal("")),
    source: z.string().default("WALK_IN"),
  }),
  z.object({
    action: z.literal("CREATE_APPLICATION"),
    instituteId: z.string().uuid(),
    programId: z.string().uuid(),
    consultantId: z.string().uuid().optional(),
    fullName: z.string().min(2),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    email: z.string().email().optional().or(z.literal("")),
    category: z.string().default("GENERAL"),
    quota: z.string().default("REGULAR"),
    meritScore: z.number().int().min(0).max(10000),
    entranceScore: z.number().int().min(0).max(10000).default(0),
  }),
  z.object({
    action: z.literal("SET_SEAT_MATRIX"),
    instituteId: z.string().uuid(),
    programId: z.string().uuid(),
    category: z.string().default("GENERAL"),
    quota: z.string().default("REGULAR"),
    totalSeats: z.number().int().min(1).max(1000),
  }),
  z.object({
    action: z.literal("GENERATE_MERIT_LIST"),
    programId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("CONVERT_TO_STUDENT"),
    applicationId: z.string().uuid(),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("admissions", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;

  if (d.action === "CREATE_LEAD") {
    const existing = await db
      .select({ id: leads.id })
      .from(leads)
      .where(
        and(
          eq(leads.tenantId, ctx.tenantId),
          eq(leads.phone, d.phone),
          isNull(leads.deletedAt)
        )
      )
      .limit(1);

    const [lead] = await db
      .insert(leads)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        programId: d.programId ?? null,
        consultantId: d.consultantId ?? null,
        source: d.source,
        fullName: d.fullName,
        phone: d.phone,
        email: d.email || null,
        duplicateFlag: existing.length > 0,
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ lead });
  }

  if (d.action === "CREATE_APPLICATION") {
    const appNo = `APP/${new Date().getFullYear().toString().slice(-2)}/${Math.floor(
      100000 + Math.random() * 900000
    )}`;
    const [app] = await db
      .insert(applications)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        programId: d.programId,
        consultantId: d.consultantId ?? null,
        applicationNumber: appNo,
        fullName: d.fullName,
        phone: d.phone,
        email: d.email || null,
        category: d.category,
        quota: d.quota,
        meritScore: d.meritScore,
        entranceScore: d.entranceScore,
        status: "SUBMITTED",
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ application: app });
  }

  if (d.action === "SET_SEAT_MATRIX") {
    const [matrix] = await db
      .insert(seatMatrix)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        programId: d.programId,
        category: d.category,
        quota: d.quota,
        totalSeats: d.totalSeats,
        createdBy: ctx.userId,
      })
      .onConflictDoUpdate({
        target: [
          seatMatrix.tenantId,
          seatMatrix.instituteId,
          seatMatrix.programId,
          seatMatrix.category,
          seatMatrix.quota,
        ],
        set: { totalSeats: d.totalSeats, updatedAt: new Date() },
      })
      .returning();
    return NextResponse.json({ seatMatrix: matrix });
  }

  if (d.action === "GENERATE_MERIT_LIST") {
    const apps = await db
      .select()
      .from(applications)
      .where(
        and(
          eq(applications.tenantId, ctx.tenantId),
          eq(applications.programId, d.programId),
          isNull(applications.deletedAt)
        )
      );

    const matrixRows = await db
      .select()
      .from(seatMatrix)
      .where(
        and(
          eq(seatMatrix.tenantId, ctx.tenantId),
          eq(seatMatrix.programId, d.programId),
          isNull(seatMatrix.deletedAt)
        )
      );

    const buckets =
      matrixRows.length > 0
        ? matrixRows.map((m) => ({
            category: m.category,
            quota: m.quota,
            availableSeats: Math.max(0, m.totalSeats - m.filledSeats),
          }))
        : [{ category: "GENERAL", quota: "REGULAR", availableSeats: 60 }];

    const allocations = generateMeritAllocation(
      apps.map((a) => ({
        applicationId: a.id,
        fullName: a.fullName,
        category: a.category,
        quota: a.quota,
        meritScore: a.meritScore,
        entranceScore: a.entranceScore,
        dob: a.dob,
      })),
      buckets
    );

    for (const alloc of allocations) {
      await db
        .update(applications)
        .set({
          status: alloc.status === "SELECTED" ? "OFFERED" : "WAITLISTED",
          updatedAt: new Date(),
        })
        .where(eq(applications.id, alloc.applicationId));
    }

    return NextResponse.json({ allocations });
  }

  // CONVERT_TO_STUDENT
  const [app] = await db
    .select()
    .from(applications)
    .where(
      and(
        eq(applications.id, d.applicationId),
        eq(applications.tenantId, ctx.tenantId)
      )
    )
    .limit(1);

  if (!app || app.convertedStudentId) {
    return NextResponse.json(
      { error: "Application not found or already converted" },
      { status: 400 }
    );
  }

  const enrollNo = `ENR/${new Date().getFullYear().toString().slice(-2)}/${Math.floor(
    100000 + Math.random() * 900000
  )}`;

  const [student] = await db
    .insert(students)
    .values({
      tenantId: ctx.tenantId,
      instituteId: app.instituteId,
      programId: app.programId,
      enrollmentNumber: enrollNo,
      fullName: app.fullName,
      mobile: app.phone,
      email: app.email,
      dob: app.dob,
      category: app.category,
      consultantId: app.consultantId,
      lifecycleStatus: "ADMITTED",
      createdBy: ctx.userId,
    })
    .returning();

  await db
    .update(applications)
    .set({
      status: "ADMITTED",
      convertedStudentId: student.id,
      consultantLockedAt: app.consultantId ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(applications.id, app.id));

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "APPLICATION_CONVERTED_TO_STUDENT",
    entityType: "student",
    entityId: student.id,
    newValues: {
      applicationId: app.id,
      enrollmentNumber: enrollNo,
      consultantId: app.consultantId,
    },
  });

  return NextResponse.json({ student });
}
