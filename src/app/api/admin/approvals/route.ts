import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  approvalRequests,
  employees,
  institutes,
  passwordResetRequests,
  userRoles,
  users,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("approvals", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const approvals = await db
    .select()
    .from(approvalRequests)
    .where(and(eq(approvalRequests.tenantId, ctx.tenantId), isNull(approvalRequests.deletedAt)))
    .orderBy(desc(approvalRequests.createdAt));

  const resets = await db
    .select()
    .from(passwordResetRequests)
    .where(
      and(
        eq(passwordResetRequests.tenantId, ctx.tenantId),
        isNull(passwordResetRequests.deletedAt)
      )
    )
    .orderBy(desc(passwordResetRequests.createdAt));

  const members = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      accountType: users.accountType,
      status: users.status,
      email: users.email,
      mobile: users.mobile,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(and(eq(users.tenantId, ctx.tenantId), isNull(users.deletedAt)))
    .orderBy(desc(users.createdAt));

  return NextResponse.json({ approvals, resets, members });
}

const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("APPROVAL"),
    requestId: z.string().uuid(),
    decision: z.enum(["APPROVED", "REJECTED"]),
    roleId: z.string().uuid().optional(),
    rejectionReason: z.string().optional(),
  }),
  z.object({
    type: z.literal("PASSWORD_RESET"),
    resetRequestId: z.string().uuid(),
    temporaryPassword: z.string().min(8),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("approvals", "approve");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (parsed.data.type === "APPROVAL") {
    const [reqRow] = await db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.id, parsed.data.requestId),
          eq(approvalRequests.tenantId, ctx.tenantId)
        )
      )
      .limit(1);

    if (!reqRow) {
      return NextResponse.json({ error: "Approval request not found" }, { status: 404 });
    }

    await db
      .update(approvalRequests)
      .set({
        status: parsed.data.decision,
        rejectionReason: parsed.data.rejectionReason ?? null,
        reviewedBy: ctx.userId,
        reviewedAt: new Date(),
      })
      .where(eq(approvalRequests.id, reqRow.id));

    await db
      .update(users)
      .set({
        status: parsed.data.decision === "APPROVED" ? "ACTIVE" : "REJECTED",
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, reqRow.userId), eq(users.tenantId, ctx.tenantId)));

    if (parsed.data.decision === "APPROVED" && parsed.data.roleId) {
      await db.insert(userRoles).values({
        tenantId: ctx.tenantId,
        userId: reqRow.userId,
        roleId: parsed.data.roleId,
        instituteId: reqRow.instituteId,
        createdBy: ctx.userId,
      });
    }

    if (parsed.data.decision === "APPROVED" && reqRow.accountType === "STAFF") {
      const [existingEmp] = await db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.tenantId, ctx.tenantId), eq(employees.userId, reqRow.userId)))
        .limit(1);

      if (!existingEmp) {
        let instId = reqRow.instituteId;
        if (!instId) {
          const [firstInst] = await db
            .select({ id: institutes.id })
            .from(institutes)
            .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt)))
            .limit(1);
          instId = firstInst?.id ?? null;
        }
        const [uRow] = await db
          .select({ fullName: users.fullName })
          .from(users)
          .where(eq(users.id, reqRow.userId))
          .limit(1);

        if (instId && uRow) {
          await db.insert(employees).values({
            tenantId: ctx.tenantId,
            instituteId: instId,
            userId: reqRow.userId,
            employeeCode: `EMP-${Date.now().toString().slice(-5)}`,
            fullName: uRow.fullName,
            designation: "Staff",
            employeeType: "TEACHING",
            createdBy: ctx.userId,
          });
        }
      }
    }

    await writeAuditLog({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      actorAccountType: ctx.accountType,
      action: `REGISTRATION_${parsed.data.decision}`,
      entityType: "user",
      entityId: reqRow.userId,
    });

    return NextResponse.json({ success: true });
  }

  const [resetRow] = await db
    .select()
    .from(passwordResetRequests)
    .where(
      and(
        eq(passwordResetRequests.id, parsed.data.resetRequestId),
        eq(passwordResetRequests.tenantId, ctx.tenantId)
      )
    )
    .limit(1);

  if (!resetRow) {
    return NextResponse.json({ error: "Reset request not found" }, { status: 404 });
  }

  const hash = await bcrypt.hash(parsed.data.temporaryPassword, 12);
  await db
    .update(users)
    .set({
      passwordHash: hash,
      mustChangePassword: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date(),
    })
    .where(and(eq(users.id, resetRow.userId), eq(users.tenantId, ctx.tenantId)));

  await db
    .update(passwordResetRequests)
    .set({
      status: "RESOLVED",
      resolvedBy: ctx.userId,
      resolvedAt: new Date(),
    })
    .where(eq(passwordResetRequests.id, resetRow.id));

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "ADMIN_RESET_USER_PASSWORD",
    entityType: "user",
    entityId: resetRow.userId,
  });

  return NextResponse.json({ success: true });
}
