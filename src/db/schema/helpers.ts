import { timestamp, uuid } from "drizzle-orm/pg-core";

export const baseTimestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdBy: uuid("created_by"),
};

export const tenantOwnedColumns = {
  tenantId: uuid("tenant_id").notNull(),
  ...baseTimestamps,
};
