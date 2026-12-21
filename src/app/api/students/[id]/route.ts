import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { students, users } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { encryptSensitive, maskAadhaar } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";

const patchStudentSchema = z.object({
  action: z.enum(["UPDATE", "TOGGLE_BLOCK"]).default("UPDATE"),
  isBlocked: z.boolean().optional(),
  fullName: z.string().min(2).optional(),
  fatherName: z.string().optional(),
  motherName: z.string().optional(),
  dob: z.string().optional(),
  address: z.string().optional(),
  mobile: z.string().optional(),
  whatsappNo: z.string().optional(),
  email: z.string().optional(),
  category: z.string().optional(),
  abcId: z.string().optional(),
  samagraId: z.string().optional(),
  panNumber: z.string().optional(),
  aadhaar: z.string().optional(),
  bankName: z.string().optional(),
  bankAccountNo: z.string().optional(),
  ifscCode: z.string().optional(),
  currentSemester: z.number().int().min(1).max(12).optional(),
  enrollmentNumber: z.string().optional(),
  admissionDate: z.string().optional(),
  academicSession: z.string().optional(),
  documentsJson: z
    .record(
      z.string(),
      z.object({
        name: z.string(),
        mimeType: z.string(),
        dataUrl: z.string(),
      })
    )
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  let ctx;
  try {
    ctx = await requirePermission("students", "edit");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const [existing] = await db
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

  if (!existing) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const d = parsed.data;

  if (d.action === "TOGGLE_BLOCK") {
    const nextBlocked = d.isBlocked ?? !existing.isBlocked;
    const [updated] = await db
      .update(students)
      .set({
        isBlocked: nextBlocked,
        lifecycleStatus: nextBlocked ? "DETAINED" : "ACTIVE",
        updatedAt: new Date(),
      })
      .where(eq(students.id, existing.id))
      .returning();

    if (existing.userId) {
      await db
        .update(users)
        .set({ status: nextBlocked ? "SUSPENDED" : "ACTIVE", updatedAt: new Date() })
        .where(eq(users.id, existing.userId));
    }

    await writeAuditLog({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorAccountType: ctx.accountType,
      action: nextBlocked ? "STUDENT_BLOCKED" : "STUDENT_UNBLOCKED",
      entityType: "student",
      entityId: existing.id,
    });

    return NextResponse.json({ student: updated });
  }

  const [updated] = await db
    .update(students)
    .set({
      ...(d.fullName ? { fullName: d.fullName } : {}),
      ...(d.fatherName !== undefined ? { fatherName: d.fatherName || null } : {}),
      ...(d.motherName !== undefined ? { motherName: d.motherName || null } : {}),
      ...(d.dob !== undefined ? { dob: d.dob || null } : {}),
      ...(d.address !== undefined ? { address: d.address || null } : {}),
      ...(d.mobile ? { mobile: d.mobile } : {}),
      ...(d.whatsappNo !== undefined ? { whatsappNo: d.whatsappNo || null } : {}),
      ...(d.email !== undefined ? { email: d.email || null } : {}),
      ...(d.category ? { category: d.category } : {}),
      ...(d.abcId !== undefined ? { abcId: d.abcId || null } : {}),
      ...(d.samagraId !== undefined ? { samagraId: d.samagraId || null } : {}),
      ...(d.panNumber !== undefined ? { panNumber: d.panNumber.toUpperCase() || null } : {}),
      ...(d.aadhaar
        ? {
            aadhaarEncrypted: encryptSensitive(d.aadhaar),
            aadhaarMasked: maskAadhaar(d.aadhaar),
          }
        : {}),
      ...(d.bankName !== undefined ? { bankName: d.bankName || null } : {}),
      ...(d.bankAccountNo !== undefined ? { bankAccountNo: d.bankAccountNo || null } : {}),
      ...(d.ifscCode !== undefined ? { ifscCode: d.ifscCode.toUpperCase() || null } : {}),
      ...(d.currentSemester ? { currentSemester: d.currentSemester } : {}),
      ...(d.enrollmentNumber ? { enrollmentNumber: d.enrollmentNumber } : {}),
      ...(d.admissionDate !== undefined ? { admissionDate: d.admissionDate || null } : {}),
      ...(d.academicSession !== undefined ? { academicSession: d.academicSession || null } : {}),
      ...(d.documentsJson
        ? {
            documentsJson: {
              ...((existing.documentsJson ?? {}) as Record<
                string,
                { name: string; mimeType: string; dataUrl: string }
              >),
              ...d.documentsJson,
            },
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(students.id, existing.id))
    .returning();

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "STUDENT_UPDATED",
    entityType: "student",
    entityId: existing.id,
  });

  return NextResponse.json({ student: updated });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  let ctx;
  try {
    ctx = await requirePermission("students", "delete");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [existing] = await db
    .select({ id: students.id })
    .from(students)
    .where(
      and(
        eq(students.id, params.id),
        eq(students.tenantId, ctx.tenantId),
        isNull(students.deletedAt)
      )
    )
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  await db
    .update(students)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(students.id, existing.id));

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "STUDENT_DELETED",
    entityType: "student",
    entityId: existing.id,
  });

  return NextResponse.json({ success: true });
}
