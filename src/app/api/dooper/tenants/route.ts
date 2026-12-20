import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { plans, tenants, users } from "@/db/schema";
import { requireDooperSession } from "@/lib/tenant-context";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    await requireDooperSession();
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const allTenants = await db
    .select()
    .from(tenants)
    .where(isNull(tenants.deletedAt))
    .orderBy(desc(tenants.createdAt));

  const allPlans = await db
    .select()
    .from(plans)
    .where(isNull(plans.deletedAt));

  return NextResponse.json({ tenants: allTenants, plans: allPlans });
}

const patchTenantSchema = z.object({
  tenantId: z.string().uuid(),
  status: z.enum(["TRIAL", "PENDING_ACTIVATION", "ACTIVE", "SUSPENDED", "CANCELLED"]).optional(),
  planId: z.string().uuid().optional(),
  resetSuperAdminPassword: z.string().min(8).optional(),
});

export async function PATCH(req: NextRequest) {
  let dooperUser;
  try {
    dooperUser = await requireDooperSession();
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchTenantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { tenantId, status, planId, resetSuperAdminPassword } = parsed.data;

  if (status || planId) {
    await db
      .update(tenants)
      .set({
        ...(status ? { status } : {}),
        ...(planId ? { planId } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, tenantId));

    await writeAuditLog({
      tenantId,
      actorUserId: dooperUser.id,
      actorAccountType: "DOOPER_ADMIN",
      action: "DOOPER_TENANT_UPDATED",
      entityType: "tenant",
      entityId: tenantId,
      newValues: { status, planId },
    });
  }

  if (resetSuperAdminPassword) {
    const hash = await bcrypt.hash(resetSuperAdminPassword, 12);
    await db
      .update(users)
      .set({
        passwordHash: hash,
        mustChangePassword: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(users.tenantId, tenantId));

    await writeAuditLog({
      tenantId,
      actorUserId: dooperUser.id,
      actorAccountType: "DOOPER_ADMIN",
      action: "DOOPER_RESET_SUPER_ADMIN_PASSWORD",
      entityType: "tenant",
      entityId: tenantId,
    });
  }

  return NextResponse.json({ success: true });
}
