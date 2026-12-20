import { db } from "@/db";
import { auditLogs } from "@/db/schema";

export interface AuditLogInput {
  tenantId?: string | null;
  actorUserId?: string | null;
  actorAccountType?: string | null;
  impersonatedBy?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      tenantId: input.tenantId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorAccountType: input.actorAccountType ?? null,
      impersonatedBy: input.impersonatedBy ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      oldValues: input.oldValues ?? null,
      newValues: input.newValues ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  } catch (err) {
    console.error("[audit] Failed to write audit log:", err);
  }
}
