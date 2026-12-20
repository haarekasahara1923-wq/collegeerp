import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, eq, isNull, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { env } from "@/lib/env";

const connectionString = env.DATABASE_URL || "postgresql://localhost:5432/collegeos";
const sql = neon(connectionString);

export const db = drizzle(sql, { schema });

export type Database = typeof db;

export function tenantWhere(
  tenantIdColumn: PgColumn,
  deletedAtColumn: PgColumn,
  tenantId: string,
  ...extra: Array<SQL | undefined>
): SQL {
  const conditions: SQL[] = [
    eq(tenantIdColumn, tenantId),
    isNull(deletedAtColumn),
  ];
  for (const item of extra) {
    if (item) conditions.push(item);
  }
  return and(...conditions)!;
}

export function assertTenantAccess<T extends { tenantId?: string | null }>(
  record: T | null | undefined,
  expectedTenantId: string
): T {
  if (!record || record.tenantId !== expectedTenantId) {
    throw new Error("FORBIDDEN_TENANT_ACCESS");
  }
  return record;
}
