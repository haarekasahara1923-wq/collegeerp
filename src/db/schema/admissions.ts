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
import { institutes, users } from "./core";
import { programs, students } from "./academics";

export const consultantStatusEnum = pgEnum("consultant_status", [
  "PENDING_APPROVAL",
  "ACTIVE",
  "SUSPENDED",
  "BLACKLISTED",
]);

export const leadStageEnum = pgEnum("lead_stage", [
  "NEW",
  "CONTACTED",
  "VISITED",
  "APPLIED",
  "DOCS_VERIFIED",
  "OFFERED",
  "ADMITTED",
  "LOST",
]);

export const commissionBasisEnum = pgEnum("commission_basis", [
  "FIXED",
  "PCT_TUITION",
  "PCT_TOTAL",
  "PCT_COLLECTED",
]);

export const commissionTriggerEnum = pgEnum("commission_trigger", [
  "FIRST_INSTALLMENT_PAID",
  "APPLICATION_FEE_PAID",
  "ADMISSION_CONFIRMED",
  "FULL_YEAR1_PAID",
]);

export const ledgerEntryTypeEnum = pgEnum("commission_ledger_entry_type", [
  "ACCRUAL",
  "ADJUSTMENT",
  "CLAWBACK",
  "PAYOUT",
  "TDS_DEDUCTION",
  "HOLD",
  "RELEASE",
  "OPENING_BALANCE",
]);

export const consultants = pgTable(
  "consultants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    userId: uuid("user_id").references(() => users.id),
    consultantType: varchar("consultant_type", { length: 32 }).notNull().default("INDIVIDUAL"),
    name: varchar("name", { length: 160 }).notNull(),
    firmName: varchar("firm_name", { length: 160 }),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 160 }),
    pan: varchar("pan", { length: 20 }),
    gstin: varchar("gstin", { length: 20 }),
    aadhaarMasked: varchar("aadhaar_masked", { length: 24 }),
    bankAccountMasked: varchar("bank_account_masked", { length: 32 }),
    bankAccountEncrypted: text("bank_account_encrypted"),
    ifscCode: varchar("ifsc_code", { length: 16 }),
    upiId: varchar("upi_id", { length: 80 }),
    referralCode: varchar("referral_code", { length: 32 }).notNull(),
    territory: varchar("territory", { length: 100 }),
    status: consultantStatusEnum("status").notNull().default("ACTIVE"),
  },
  (table) => ({
    tenantRefUq: uniqueIndex("consultants_tenant_ref_uq").on(table.tenantId, table.referralCode),
    tenantIdx: index("consultants_tenant_idx").on(table.tenantId),
  })
);

export const consultantInstitutes = pgTable(
  "consultant_institutes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    consultantId: uuid("consultant_id").references(() => consultants.id).notNull(),
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
  },
  (table) => ({
    uq: uniqueIndex("consultant_inst_uq").on(table.consultantId, table.instituteId),
  })
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    programId: uuid("program_id").references(() => programs.id),
    consultantId: uuid("consultant_id").references(() => consultants.id),
    source: varchar("source", { length: 40 }).notNull().default("WALK_IN"),
    stage: leadStageEnum("stage").notNull().default("NEW"),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 160 }),
    duplicateFlag: boolean("duplicate_flag").notNull().default(false),
    notes: text("notes"),
  },
  (table) => ({
    tenantPhoneIdx: index("leads_tenant_phone_idx").on(table.tenantId, table.phone),
  })
);

export const seatMatrix = pgTable(
  "seat_matrix",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    programId: uuid("program_id").references(() => programs.id).notNull(),
    category: varchar("category", { length: 32 }).notNull().default("GENERAL"),
    quota: varchar("quota", { length: 32 }).notNull().default("REGULAR"),
    totalSeats: integer("total_seats").notNull().default(60),
    filledSeats: integer("filled_seats").notNull().default(0),
  },
  (table) => ({
    uq: uniqueIndex("seat_matrix_uq").on(
      table.tenantId,
      table.instituteId,
      table.programId,
      table.category,
      table.quota
    ),
  })
);

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    programId: uuid("program_id").references(() => programs.id).notNull(),
    leadId: uuid("lead_id").references(() => leads.id),
    consultantId: uuid("consultant_id").references(() => consultants.id),
    consultantLockedAt: timestamp("consultant_locked_at", { withTimezone: true }),
    applicationNumber: varchar("application_number", { length: 64 }).notNull(),
    enrollmentNumber: varchar("enrollment_number", { length: 64 }),
    admissionDate: varchar("admission_date", { length: 16 }),
    academicSession: varchar("academic_session", { length: 32 }),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    fatherName: varchar("father_name", { length: 160 }),
    motherName: varchar("mother_name", { length: 160 }),
    phone: varchar("phone", { length: 20 }).notNull(),
    whatsappNo: varchar("whatsapp_no", { length: 20 }),
    email: varchar("email", { length: 160 }),
    dob: varchar("dob", { length: 16 }),
    address: text("address"),
    category: varchar("category", { length: 32 }).notNull().default("GENERAL"),
    quota: varchar("quota", { length: 32 }).notNull().default("REGULAR"),
    meritScore: integer("merit_score").notNull().default(0), // stored *100 e.g. 85.50% -> 8550
    entranceScore: integer("entrance_score").notNull().default(0),
    aadhaarNumber: varchar("aadhaar_number", { length: 24 }),
    panNumber: varchar("pan_number", { length: 20 }),
    samagraId: varchar("samagra_id", { length: 32 }),
    aparId: varchar("apar_id", { length: 32 }),
    bankName: varchar("bank_name", { length: 120 }),
    bankAccountNo: varchar("bank_account_no", { length: 40 }),
    ifscCode: varchar("ifsc_code", { length: 20 }),
    semesterNumber: integer("semester_number").notNull().default(1),
    standardFeePaise: bigint("standard_fee_paise", { mode: "number" }).notNull().default(0),
    waiverPaise: bigint("waiver_paise", { mode: "number" }).notNull().default(0),
    scholarshipPaise: bigint("scholarship_paise", { mode: "number" }).notNull().default(0),
    previousDuesPaise: bigint("previous_dues_paise", { mode: "number" }).notNull().default(0),
    netFeePaise: bigint("net_fee_paise", { mode: "number" }).notNull().default(0),
    documentsJson: jsonb("documents_json").$type<Record<string, { name: string; mimeType: string; dataUrl: string }>>().default({}),
    status: varchar("status", { length: 32 }).notNull().default("SUBMITTED"),
    docsVerified: boolean("docs_verified").notNull().default(false),
    convertedStudentId: uuid("converted_student_id").references(() => students.id),
  },
  (table) => ({
    appNoUq: uniqueIndex("applications_no_uq").on(table.tenantId, table.applicationNumber),
    tenantIdx: index("applications_tenant_idx").on(table.tenantId),
  })
);

export const commissionPlans = pgTable(
  "commission_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id),
    programId: uuid("program_id").references(() => programs.id),
    consultantId: uuid("consultant_id").references(() => consultants.id),
    name: varchar("name", { length: 160 }).notNull(),
    basis: commissionBasisEnum("basis").notNull().default("FIXED"),
    triggerEvent: commissionTriggerEnum("trigger_event")
      .notNull()
      .default("FIRST_INSTALLMENT_PAID"),
    flatAmountPaise: bigint("flat_amount_paise", { mode: "number" }).notNull().default(0),
    rateBps: integer("rate_bps").notNull().default(0), // 1000 = 10%
    holdPeriodDays: integer("hold_period_days").notNull().default(15),
    tds194hRateBps: integer("tds_194h_rate_bps").notNull().default(500),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => ({
    tenantIdx: index("commission_plans_tenant_idx").on(table.tenantId),
  })
);

export const commissionSlabs = pgTable(
  "commission_slabs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    planId: uuid("plan_id").references(() => commissionPlans.id, { onDelete: "cascade" }).notNull(),
    minAdmissions: integer("min_admissions").notNull(),
    maxAdmissions: integer("max_admissions").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull().default(0),
    rateBps: integer("rate_bps").notNull().default(0),
  },
  (table) => ({
    planIdx: index("commission_slabs_plan_idx").on(table.planId),
  })
);

export const commissionLedgerEntries = pgTable(
  "commission_ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    consultantId: uuid("consultant_id").references(() => consultants.id).notNull(),
    studentId: uuid("student_id").references(() => students.id),
    applicationId: uuid("application_id").references(() => applications.id),
    planId: uuid("plan_id").references(() => commissionPlans.id),
    entryType: ledgerEntryTypeEnum("entry_type").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    runningBalancePaise: bigint("running_balance_paise", { mode: "number" }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("PAYABLE"),
    narration: text("narration").notNull(),
  },
  (table) => ({
    consultantIdx: index("comm_ledger_consultant_idx").on(table.tenantId, table.consultantId),
  })
);

export const commissionPayoutBatches = pgTable(
  "commission_payout_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    batchNumber: varchar("batch_number", { length: 64 }).notNull(),
    periodLabel: varchar("period_label", { length: 64 }).notNull(),
    totalGrossPaise: bigint("total_gross_paise", { mode: "number" }).notNull().default(0),
    totalTdsPaise: bigint("total_tds_paise", { mode: "number" }).notNull().default(0),
    totalNetPaise: bigint("total_net_paise", { mode: "number" }).notNull().default(0),
    status: varchar("status", { length: 24 }).notNull().default("DRAFT"),
    paymentMode: varchar("payment_mode", { length: 24 }),
    utrNumber: varchar("utr_number", { length: 80 }),
    approvedBy: uuid("approved_by"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (table) => ({
    tenantIdx: index("payout_batches_tenant_idx").on(table.tenantId),
  })
);
