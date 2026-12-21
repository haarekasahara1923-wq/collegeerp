import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  applications,
  consultants,
  feeDemands,
  feeLedgerEntries,
  institutes,
  leads,
  programs,
  seatMatrix,
  students,
  users,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { generateMeritAllocation } from "@/lib/engines/merit";
import { encryptSensitive, maskAadhaar } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { sendNotification } from "@/lib/notifications";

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
        .select({
          id: programs.id,
          name: programs.name,
          code: programs.code,
          degreeLevel: programs.degreeLevel,
          totalSemesters: programs.totalSemesters,
          standardFeePaise: programs.standardFeePaise,
          instituteId: programs.instituteId,
        })
        .from(programs)
        .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
      db
        .select({
          id: consultants.id,
          name: consultants.name,
          phone: consultants.phone,
          referralCode: consultants.referralCode,
          status: consultants.status,
        })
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

const docEntrySchema = z.object({
  name: z.string(),
  mimeType: z.string(),
  dataUrl: z.string(),
});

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
    attributionType: z.enum(["DIRECT", "CONSULTANT"]).default("DIRECT"),
    consultantId: z.string().uuid().optional(),
    newConsultantName: z.string().optional(),
    newConsultantPhone: z.string().optional(),
    enrollmentNumber: z.string().optional().default(""),
    admissionDate: z.string().optional().default(""),
    academicSession: z.string().optional().default("2026-27"),
    fullName: z.string().min(2),
    fatherName: z.string().optional().default(""),
    motherName: z.string().optional().default(""),
    dob: z.string().optional().default(""),
    address: z.string().optional().default(""),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    whatsappNo: z.string().optional().default(""),
    email: z.string().email().optional().or(z.literal("")),
    category: z.string().default("GENERAL"),
    quota: z.string().default("REGULAR"),
    meritScore: z.number().int().min(0).max(10000),
    entranceScore: z.number().int().min(0).max(10000).default(0),
    aadhaarNumber: z.string().optional().default(""),
    panNumber: z.string().optional().default(""),
    samagraId: z.string().optional().default(""),
    aparId: z.string().optional().default(""),
    bankName: z.string().optional().default(""),
    bankAccountNo: z.string().optional().default(""),
    ifscCode: z.string().optional().default(""),
    semesterNumber: z.number().int().min(1).max(12).default(1),
    standardFeePaise: z.number().int().min(0).default(0),
    waiverPaise: z.number().int().min(0).default(0),
    scholarshipPaise: z.number().int().min(0).default(0),
    previousDuesPaise: z.number().int().min(0).default(0),
    documentsJson: z.record(z.string(), docEntrySchema).optional().default({}),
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
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten() },
      { status: 400 }
    );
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
    let resolvedConsultantId: string | null = null;
    let newConsultantPending = false;

    if (d.attributionType === "CONSULTANT") {
      if (d.consultantId) {
        resolvedConsultantId = d.consultantId;
      } else if (d.newConsultantName?.trim() && d.newConsultantPhone?.trim()) {
        const referralCode = `REF-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
        const [newCons] = await db
          .insert(consultants)
          .values({
            tenantId: ctx.tenantId,
            consultantType: "INDIVIDUAL",
            name: d.newConsultantName.trim(),
            phone: d.newConsultantPhone.trim(),
            referralCode,
            status: "PENDING_APPROVAL",
            createdBy: ctx.userId,
          })
          .returning();

        resolvedConsultantId = newCons.id;
        newConsultantPending = true;

        // Real-time notification to all Super Admins of this tenant
        const superAdmins = await db
          .select({ id: users.id, email: users.email, mobile: users.mobile })
          .from(users)
          .where(
            and(
              eq(users.tenantId, ctx.tenantId),
              eq(users.accountType, "SUPER_ADMIN"),
              isNull(users.deletedAt)
            )
          );

        for (const admin of superAdmins) {
          await sendNotification({
            tenantId: ctx.tenantId,
            userId: admin.id,
            toEmail: admin.email,
            toPhone: admin.mobile,
            channel: "IN_APP",
            title: "New Consultant Registration Pending",
            body: `New consultant "${newCons.name}" (${newCons.phone}, Ref: ${referralCode}) was submitted via Admission CRM for student "${d.fullName}" and requires approval.`,
            metadata: { consultantId: newCons.id, type: "CONSULTANT_APPROVAL" },
          });
        }
      }
    }

    const netFeePaise = Math.max(
      0,
      d.previousDuesPaise + d.standardFeePaise - d.waiverPaise - d.scholarshipPaise
    );

    const appNo = `APP/${new Date().getFullYear().toString().slice(-2)}/${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const [app] = await db
      .insert(applications)
      .values({
        tenantId: ctx.tenantId,
        instituteId: d.instituteId,
        programId: d.programId,
        consultantId: resolvedConsultantId,
        applicationNumber: appNo,
        enrollmentNumber: d.enrollmentNumber || null,
        admissionDate: d.admissionDate || new Date().toISOString().slice(0, 10),
        academicSession: d.academicSession || "2026-27",
        fullName: d.fullName,
        fatherName: d.fatherName || null,
        motherName: d.motherName || null,
        phone: d.phone,
        whatsappNo: d.whatsappNo || d.phone,
        email: d.email || null,
        dob: d.dob || null,
        address: d.address || null,
        category: d.category,
        quota: d.quota,
        meritScore: d.meritScore,
        entranceScore: d.entranceScore,
        aadhaarNumber: d.aadhaarNumber || null,
        panNumber: d.panNumber ? d.panNumber.toUpperCase() : null,
        samagraId: d.samagraId || null,
        aparId: d.aparId || null,
        bankName: d.bankName || null,
        bankAccountNo: d.bankAccountNo || null,
        ifscCode: d.ifscCode ? d.ifscCode.toUpperCase() : null,
        semesterNumber: d.semesterNumber,
        standardFeePaise: d.standardFeePaise,
        waiverPaise: d.waiverPaise,
        scholarshipPaise: d.scholarshipPaise,
        previousDuesPaise: d.previousDuesPaise,
        netFeePaise,
        documentsJson: d.documentsJson ?? {},
        status: "SUBMITTED",
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ application: app, newConsultantPending });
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

  const enrollNo =
    app.enrollmentNumber?.trim() ||
    `ENR/${new Date().getFullYear().toString().slice(-2)}/${Math.floor(
      100000 + Math.random() * 900000
    )}`;

  const [student] = await db
    .insert(students)
    .values({
      tenantId: ctx.tenantId,
      instituteId: app.instituteId,
      programId: app.programId,
      currentSemester: app.semesterNumber || 1,
      enrollmentNumber: enrollNo,
      admissionDate: app.admissionDate,
      academicSession: app.academicSession,
      fullName: app.fullName,
      fatherName: app.fatherName,
      motherName: app.motherName,
      dob: app.dob,
      address: app.address,
      category: app.category,
      abcId: app.aparId,
      samagraId: app.samagraId,
      panNumber: app.panNumber,
      aadhaarEncrypted: app.aadhaarNumber ? encryptSensitive(app.aadhaarNumber) : null,
      aadhaarMasked: app.aadhaarNumber ? maskAadhaar(app.aadhaarNumber) : null,
      mobile: app.phone,
      whatsappNo: app.whatsappNo || app.phone,
      email: app.email,
      bankName: app.bankName,
      bankAccountNo: app.bankAccountNo,
      ifscCode: app.ifscCode,
      documentsJson: app.documentsJson ?? {},
      lifecycleStatus: "ADMITTED",
      consultantId: app.consultantId,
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

  // Auto-create Fee Demand & Fee Ledger entry if netFeePaise > 0 or standardFeePaise > 0
  const grossDemandPaise = app.standardFeePaise + app.previousDuesPaise;
  const totalConcessionPaise = app.waiverPaise + app.scholarshipPaise;
  const netPayablePaise = Math.max(0, grossDemandPaise - totalConcessionPaise);

  if (grossDemandPaise > 0) {
    const [demand] = await db
      .insert(feeDemands)
      .values({
        tenantId: ctx.tenantId,
        instituteId: app.instituteId,
        studentId: student.id,
        semesterNumber: app.semesterNumber || 1,
        totalAmountPaise: grossDemandPaise,
        waiverPaise: app.waiverPaise,
        scholarshipPaise: app.scholarshipPaise,
        previousDuesPaise: app.previousDuesPaise,
        concessionPaise: totalConcessionPaise,
        paidAmountPaise: 0,
        installmentsCount: 1,
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        status: netPayablePaise === 0 ? "PAID" : "PENDING",
        createdBy: ctx.userId,
      })
      .returning();

    await db.insert(feeLedgerEntries).values({
      tenantId: ctx.tenantId,
      studentId: student.id,
      demandId: demand.id,
      entryType: "DEMAND",
      debitPaise: netPayablePaise,
      creditPaise: 0,
      runningBalancePaise: netPayablePaise,
      narration: `Admission Fee Demand (Sem ${app.semesterNumber || 1}) — Std Fee + Prev Dues minus Waiver/Scholarship`,
      createdBy: ctx.userId,
    });
  }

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
