import { NextRequest, NextResponse } from "next/server";
import { eq, isNull, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tenants, tenantSettings } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { generateCollegeId } from "@/lib/college-id";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("settings", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.id, ctx.tenantId), isNull(tenants.deletedAt)))
    .limit(1);

  const [settings] = await db
    .select()
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, ctx.tenantId))
    .limit(1);

  return NextResponse.json({ tenant, settings });
}

const updateOverviewSchema = z.object({
  action: z
    .enum([
      "TOGGLE_SIGNUPS",
      "REGENERATE_COLLEGE_ID",
      "UPDATE_SETTINGS",
      "COMPLETE_ONBOARDING",
    ])
    .optional(),
  signupPausedStaff: z.boolean().optional(),
  signupPausedStudent: z.boolean().optional(),
  signupPausedConsultant: z.boolean().optional(),
  autoApproveStaff: z.boolean().optional(),
  autoApproveStudent: z.boolean().optional(),
  autoApproveConsultant: z.boolean().optional(),
  gradingScaleType: z.string().optional(),
  receiptNumberFormat: z.string().optional(),
  enrollmentNumberFormat: z.string().optional(),
  razorpayLinkedAccountId: z.string().optional(),
  statutoryConfig: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("settings", "edit");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateOverviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const data = parsed.data;

  if (data.action === "REGENERATE_COLLEGE_ID") {
    const newCode = generateCollegeId("CLG");
    await db
      .update(tenants)
      .set({ tenantCode: newCode, updatedAt: new Date() })
      .where(eq(tenants.id, ctx.tenantId));

    await writeAuditLog({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorAccountType: ctx.accountType,
      action: "COLLEGE_ID_REGENERATED",
      entityType: "tenant",
      entityId: ctx.tenantId,
      newValues: { tenantCode: newCode },
    });

    return NextResponse.json({ success: true, tenantCode: newCode });
  }

  if (data.action === "TOGGLE_SIGNUPS") {
    await db
      .update(tenants)
      .set({
        ...(data.signupPausedStaff !== undefined ? { signupPausedStaff: data.signupPausedStaff } : {}),
        ...(data.signupPausedStudent !== undefined ? { signupPausedStudent: data.signupPausedStudent } : {}),
        ...(data.signupPausedConsultant !== undefined ? { signupPausedConsultant: data.signupPausedConsultant } : {}),
        ...(data.autoApproveStaff !== undefined ? { autoApproveStaff: data.autoApproveStaff } : {}),
        ...(data.autoApproveStudent !== undefined ? { autoApproveStudent: data.autoApproveStudent } : {}),
        ...(data.autoApproveConsultant !== undefined ? { autoApproveConsultant: data.autoApproveConsultant } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, ctx.tenantId));
  }

  if (data.action === "UPDATE_SETTINGS" || data.action === "COMPLETE_ONBOARDING") {
    await db
      .update(tenantSettings)
      .set({
        ...(data.gradingScaleType ? { gradingScaleType: data.gradingScaleType } : {}),
        ...(data.receiptNumberFormat ? { receiptNumberFormat: data.receiptNumberFormat } : {}),
        ...(data.enrollmentNumberFormat ? { enrollmentNumberFormat: data.enrollmentNumberFormat } : {}),
        ...(data.razorpayLinkedAccountId !== undefined
          ? { razorpayLinkedAccountId: data.razorpayLinkedAccountId }
          : {}),
        ...(data.statutoryConfig ? { statutoryConfig: data.statutoryConfig } : {}),
        ...(data.action === "COMPLETE_ONBOARDING" ? { onboardingCompleted: true } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tenantSettings.tenantId, ctx.tenantId));
  }

  return NextResponse.json({ success: true });
}
