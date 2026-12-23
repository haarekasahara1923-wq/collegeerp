import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tenantSettings } from "@/db/schema";

export interface SalaryAdvanceRecord {
  id: string;
  employeeId: string;
  userId: string;
  staffName: string;
  employeeCode: string;
  requestedAmountPaise: number;
  approvedAmountPaise: number;
  reason: string;
  monthYear: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason?: string | null;
  deductedInPayrollRunId?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

async function getTenantConfigRow(tenantId: string) {
  const [row] = await db
    .select({ id: tenantSettings.id, statutoryConfig: tenantSettings.statutoryConfig })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);
  return row ?? null;
}

async function saveTenantConfig(tenantId: string, nextCfg: Record<string, unknown>) {
  const row = await getTenantConfigRow(tenantId);
  if (row) {
    await db
      .update(tenantSettings)
      .set({ statutoryConfig: nextCfg, updatedAt: new Date() })
      .where(eq(tenantSettings.id, row.id));
  } else {
    await db.insert(tenantSettings).values({
      tenantId,
      statutoryConfig: nextCfg,
    });
  }
}

export async function getCommonStaffIds(tenantId: string): Promise<string[]> {
  const row = await getTenantConfigRow(tenantId);
  const cfg = (row?.statutoryConfig ?? {}) as Record<string, unknown>;
  const ids = cfg.commonStaffIds;
  return Array.isArray(ids) ? (ids as string[]) : [];
}

export async function setEmployeeCommonStaff(
  tenantId: string,
  employeeId: string,
  isCommon: boolean
): Promise<void> {
  const row = await getTenantConfigRow(tenantId);
  const cfg = ((row?.statutoryConfig ?? {}) as Record<string, unknown>) || {};
  const existing = Array.isArray(cfg.commonStaffIds)
    ? (cfg.commonStaffIds as string[])
    : [];
  const nextSet = new Set(existing);
  if (isCommon) {
    nextSet.add(employeeId);
  } else {
    nextSet.delete(employeeId);
  }
  await saveTenantConfig(tenantId, {
    ...cfg,
    commonStaffIds: Array.from(nextSet),
  });
}

export async function getSalaryAdvances(tenantId: string): Promise<SalaryAdvanceRecord[]> {
  const row = await getTenantConfigRow(tenantId);
  const cfg = (row?.statutoryConfig ?? {}) as Record<string, unknown>;
  const list = cfg.salaryAdvances;
  return Array.isArray(list) ? (list as SalaryAdvanceRecord[]) : [];
}

export async function saveSalaryAdvances(
  tenantId: string,
  advances: SalaryAdvanceRecord[]
): Promise<void> {
  const row = await getTenantConfigRow(tenantId);
  const cfg = ((row?.statutoryConfig ?? {}) as Record<string, unknown>) || {};
  await saveTenantConfig(tenantId, {
    ...cfg,
    salaryAdvances: advances,
  });
}
