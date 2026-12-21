import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  bigint,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenantOwnedColumns } from "./helpers";
import { institutes } from "./core";
import { programs, students } from "./academics";

export const accountGroupEnum = pgEnum("account_group", [
  "ASSET",
  "LIABILITY",
  "INCOME",
  "EXPENSE",
  "EQUITY",
]);

export const voucherTypeEnum = pgEnum("voucher_type", [
  "RECEIPT",
  "PAYMENT",
  "JOURNAL",
  "CONTRA",
]);

export const feeHeads = pgTable(
  "fee_heads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    isGstApplicable: boolean("is_gst_applicable").notNull().default(false),
    gstRateBps: integer("gst_rate_bps").notNull().default(0),
    isRefundable: boolean("is_refundable").notNull().default(false),
  },
  (table) => ({
    tenantCodeUq: uniqueIndex("fee_heads_uq").on(table.tenantId, table.code),
  })
);

export const feeStructures = pgTable(
  "fee_structures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    programId: uuid("program_id").references(() => programs.id).notNull(),
    semesterNumber: integer("semester_number").notNull().default(1),
    category: varchar("category", { length: 32 }).notNull().default("GENERAL"),
    quota: varchar("quota", { length: 32 }).notNull().default("REGULAR"),
    totalAmountPaise: bigint("total_amount_paise", { mode: "number" }).notNull(),
  },
  (table) => ({
    tenantIdx: index("fee_structures_tenant_idx").on(table.tenantId),
  })
);

export const feeDemands = pgTable(
  "fee_demands",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    studentId: uuid("student_id").references(() => students.id).notNull(),
    semesterNumber: integer("semester_number").notNull().default(1),
    totalAmountPaise: bigint("total_amount_paise", { mode: "number" }).notNull(),
    waiverPaise: bigint("waiver_paise", { mode: "number" }).notNull().default(0),
    scholarshipPaise: bigint("scholarship_paise", { mode: "number" }).notNull().default(0),
    previousDuesPaise: bigint("previous_dues_paise", { mode: "number" }).notNull().default(0),
    concessionPaise: bigint("concession_paise", { mode: "number" }).notNull().default(0),
    paidAmountPaise: bigint("paid_amount_paise", { mode: "number" }).notNull().default(0),
    installmentsCount: integer("installments_count").notNull().default(1),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("PENDING"),
  },
  (table) => ({
    studentIdx: index("fee_demands_student_idx").on(table.tenantId, table.studentId),
  })
);

export const feePayments = pgTable(
  "fee_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    demandId: uuid("demand_id").references(() => feeDemands.id).notNull(),
    studentId: uuid("student_id").references(() => students.id).notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    mode: varchar("mode", { length: 24 }).notNull().default("RAZORPAY"),
    receiptNumber: varchar("receipt_number", { length: 64 }).notNull(),
    razorpayPaymentId: varchar("razorpay_payment_id", { length: 80 }),
    status: varchar("status", { length: 24 }).notNull().default("CAPTURED"),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    receiptUq: uniqueIndex("fee_payments_receipt_uq").on(table.tenantId, table.receiptNumber),
    studentIdx: index("fee_payments_student_idx").on(table.tenantId, table.studentId),
  })
);

export const razorpayOrders = pgTable(
  "razorpay_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    demandId: uuid("demand_id").references(() => feeDemands.id).notNull(),
    studentId: uuid("student_id").references(() => students.id).notNull(),
    razorpayOrderId: varchar("razorpay_order_id", { length: 80 }).notNull().unique(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    currency: varchar("currency", { length: 8 }).notNull().default("INR"),
    status: varchar("status", { length: 24 }).notNull().default("CREATED"),
  },
  (table) => ({
    tenantIdx: index("razorpay_orders_tenant_idx").on(table.tenantId),
  })
);

export const razorpayEvents = pgTable("razorpay_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  razorpayEventId: varchar("razorpay_event_id", { length: 120 }).notNull().unique(),
  eventType: varchar("event_type", { length: 64 }).notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    accountGroup: accountGroupEnum("account_group").notNull(),
    isSystem: boolean("is_system").notNull().default(false),
  },
  (table) => ({
    tenantCodeUq: uniqueIndex("accounts_tenant_code_uq").on(table.tenantId, table.code),
  })
);

export const vouchers = pgTable(
  "vouchers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id),
    voucherNumber: varchar("voucher_number", { length: 64 }).notNull(),
    voucherType: voucherTypeEnum("voucher_type").notNull(),
    voucherDate: timestamp("voucher_date", { withTimezone: true }).defaultNow().notNull(),
    narration: text("narration").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("POSTED"),
  },
  (table) => ({
    tenantNoUq: uniqueIndex("vouchers_tenant_no_uq").on(table.tenantId, table.voucherNumber),
  })
);

export const voucherLines = pgTable(
  "voucher_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    voucherId: uuid("voucher_id").references(() => vouchers.id, { onDelete: "cascade" }).notNull(),
    accountId: uuid("account_id").references(() => accounts.id).notNull(),
    debitPaise: bigint("debit_paise", { mode: "number" }).notNull().default(0),
    creditPaise: bigint("credit_paise", { mode: "number" }).notNull().default(0),
  },
  (table) => ({
    voucherIdx: index("voucher_lines_voucher_idx").on(table.voucherId),
  })
);

export const feeLedgerEntries = pgTable(
  "fee_ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    studentId: uuid("student_id").references(() => students.id).notNull(),
    demandId: uuid("demand_id").references(() => feeDemands.id),
    paymentId: uuid("payment_id").references(() => feePayments.id),
    entryType: varchar("entry_type", { length: 24 }).notNull(), // DEMAND, PAYMENT, WAIVER, SCHOLARSHIP, REFUND
    debitPaise: bigint("debit_paise", { mode: "number" }).notNull().default(0),
    creditPaise: bigint("credit_paise", { mode: "number" }).notNull().default(0),
    runningBalancePaise: bigint("running_balance_paise", { mode: "number" }).notNull().default(0),
    receiptNumber: varchar("receipt_number", { length: 64 }),
    narration: text("narration").notNull(),
  },
  (table) => ({
    studentIdx: index("fee_ledger_student_idx").on(table.tenantId, table.studentId),
  })
);

export const expenseHeads = pgTable(
  "expense_heads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
  },
  (table) => ({
    tenantCodeUq: uniqueIndex("expense_heads_uq").on(table.tenantId, table.code),
  })
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id),
    expenseHeadId: uuid("expense_head_id").references(() => expenseHeads.id).notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    paymentMode: varchar("payment_mode", { length: 24 }).notNull().default("CASH"),
    expenseDate: varchar("expense_date", { length: 16 }).notNull(),
    narration: text("narration").notNull(),
    voucherId: uuid("voucher_id").references(() => vouchers.id),
  },
  (table) => ({
    tenantIdx: index("expenses_tenant_idx").on(table.tenantId),
  })
);
