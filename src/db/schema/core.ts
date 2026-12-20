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
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { baseTimestamps, tenantOwnedColumns } from "./helpers";

export const tenantTypeEnum = pgEnum("tenant_type", [
  "UNIVERSITY",
  "COLLEGE_GROUP",
]);

export const tenantStatusEnum = pgEnum("tenant_status", [
  "TRIAL",
  "PENDING_ACTIVATION",
  "ACTIVE",
  "SUSPENDED",
  "CANCELLED",
]);

export const accountTypeEnum = pgEnum("account_type", [
  "DOOPER_ADMIN",
  "SUPER_ADMIN",
  "STAFF",
  "STUDENT",
  "GUARDIAN",
  "CONSULTANT",
]);

export const userStatusEnum = pgEnum("user_status", [
  "ACTIVE",
  "PENDING_APPROVAL",
  "REJECTED",
  "SUSPENDED",
  "LOCKED",
]);

export const approvalStatusEnum = pgEnum("approval_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

export const permissionActionEnum = pgEnum("permission_action", [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
]);

export const plans = pgTable("plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  monthlyPricePaise: bigint("monthly_price_paise", { mode: "number" }).notNull().default(0),
  annualPricePaise: bigint("annual_price_paise", { mode: "number" }).notNull().default(0),
  perStudentPaise: bigint("per_student_paise", { mode: "number" }).notNull().default(0),
  maxInstitutes: integer("max_institutes").notNull().default(1),
  maxStudents: integer("max_students").notNull().default(1000),
  maxStorageMb: integer("max_storage_mb").notNull().default(10240),
  enabledModules: jsonb("enabled_modules").$type<string[]>().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  ...baseTimestamps,
});

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantCode: varchar("tenant_code", { length: 24 }).notNull(),
    slug: varchar("slug", { length: 64 }).notNull(),
    customDomain: varchar("custom_domain", { length: 255 }),
    name: varchar("name", { length: 200 }).notNull(),
    tenantType: tenantTypeEnum("tenant_type").notNull(),
    status: tenantStatusEnum("status").notNull().default("TRIAL"),
    affiliatingUniversityName: varchar("affiliating_university_name", { length: 200 }),
    affiliationCode: varchar("affiliation_code", { length: 80 }),
    officialEmail: varchar("official_email", { length: 160 }).notNull(),
    officialPhone: varchar("official_phone", { length: 20 }).notNull(),
    gstin: varchar("gstin", { length: 20 }),
    pan: varchar("pan", { length: 20 }),
    tan: varchar("tan", { length: 20 }),
    logoUrl: text("logo_url"),
    primaryColor: varchar("primary_color", { length: 16 }).default("#1d4ed8"),
    planId: uuid("plan_id").references(() => plans.id),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    signupPausedStaff: boolean("signup_paused_staff").notNull().default(false),
    signupPausedStudent: boolean("signup_paused_student").notNull().default(false),
    signupPausedConsultant: boolean("signup_paused_consultant").notNull().default(false),
    autoApproveStaff: boolean("auto_approve_staff").notNull().default(false),
    autoApproveStudent: boolean("auto_approve_student").notNull().default(false),
    autoApproveConsultant: boolean("auto_approve_consultant").notNull().default(false),
    ...baseTimestamps,
  },
  (table) => ({
    tenantCodeUnique: uniqueIndex("tenants_tenant_code_uq").on(table.tenantCode),
    slugUnique: uniqueIndex("tenants_slug_uq").on(table.slug),
    customDomainIdx: index("tenants_custom_domain_idx").on(table.customDomain),
  })
);

export const tenantSettings = pgTable(
  "tenant_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    academicYearStartMonth: integer("academic_year_start_month").notNull().default(7),
    gradingScaleType: varchar("grading_scale_type", { length: 32 }).notNull().default("10_POINT_UGC"),
    receiptNumberFormat: varchar("receipt_number_format", { length: 64 }).notNull().default("{INST}/{FY}/{SEQ}"),
    enrollmentNumberFormat: varchar("enrollment_number_format", { length: 64 }).notNull().default("{INST}/{YY}/{SEQ}"),
    registrationNumberFormat: varchar("registration_number_format", { length: 64 }).notNull().default("REG/{YY}/{SEQ}"),
    bankDetails: jsonb("bank_details").$type<Record<string, string>>().default({}),
    razorpayLinkedAccountId: varchar("razorpay_linked_account_id", { length: 80 }),
    featureToggles: jsonb("feature_toggles").$type<Record<string, boolean>>().notNull().default({}),
    statutoryConfig: jsonb("statutory_config").$type<Record<string, unknown>>().notNull().default({
      tds194hRateBps: 500,
      tds194hThresholdPaise: 1500000,
      pfEmployeeRateBps: 1200,
      pfEmployerRateBps: 1200,
      pfWageCeilingPaise: 1500000,
      esiEmployeeRateBps: 75,
      esiEmployerRateBps: 325,
      esiWageCeilingPaise: 2100000,
    }),
    dpdpConsentText: text("dpdp_consent_text"),
    dataRetentionDays: integer("data_retention_days").notNull().default(2555),
    onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
    onboardingStep: integer("onboarding_step").notNull().default(1),
  },
  (table) => ({
    tenantUnique: uniqueIndex("tenant_settings_tenant_uq").on(table.tenantId),
  })
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    planId: uuid("plan_id").references(() => plans.id).notNull(),
    billingCycle: varchar("billing_cycle", { length: 20 }).notNull().default("MONTHLY"),
    status: varchar("status", { length: 30 }).notNull().default("ACTIVE"),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }).notNull(),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull().default(0),
    gstPaise: bigint("gst_paise", { mode: "number" }).notNull().default(0),
    razorpaySubscriptionId: varchar("razorpay_subscription_id", { length: 80 }),
    invoiceNumber: varchar("invoice_number", { length: 64 }),
  },
  (table) => ({
    tenantIdx: index("subscriptions_tenant_idx").on(table.tenantId),
  })
);

export const institutes = pgTable(
  "institutes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteCode: varchar("institute_code", { length: 32 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    shortName: varchar("short_name", { length: 32 }).notNull(),
    address: text("address"),
    city: varchar("city", { length: 80 }),
    state: varchar("state", { length: 80 }),
    pincode: varchar("pincode", { length: 12 }),
    phone: varchar("phone", { length: 20 }),
    email: varchar("email", { length: 160 }),
    website: varchar("website", { length: 255 }),
    logoUrl: text("logo_url"),
    affiliationNumber: varchar("affiliation_number", { length: 80 }),
    aisheCode: varchar("aishe_code", { length: 40 }),
    naacGrade: varchar("naac_grade", { length: 16 }),
    recognitionBody: varchar("recognition_body", { length: 100 }),
    affiliationValidUpto: timestamp("affiliation_valid_upto", { withTimezone: true }),
    signupPaused: boolean("signup_paused").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => ({
    tenantInstCodeUq: uniqueIndex("institutes_tenant_code_uq").on(table.tenantId, table.instituteCode),
    tenantIdx: index("institutes_tenant_idx").on(table.tenantId),
  })
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    accountType: accountTypeEnum("account_type").notNull(),
    status: userStatusEnum("status").notNull().default("ACTIVE"),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    email: varchar("email", { length: 160 }),
    mobile: varchar("mobile", { length: 20 }),
    passwordHash: text("password_hash").notNull(),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    defaultInstituteId: uuid("default_institute_id"),
    profileMetadata: jsonb("profile_metadata").$type<Record<string, unknown>>().default({}),
    ...baseTimestamps,
  },
  (table) => ({
    singleDooperAdmin: uniqueIndex("users_single_dooper_admin_uq")
      .on(table.accountType)
      .where(sql`account_type = 'DOOPER_ADMIN' AND deleted_at IS NULL`),
    tenantEmailUq: uniqueIndex("users_tenant_email_uq")
      .on(table.tenantId, table.email)
      .where(sql`email IS NOT NULL AND deleted_at IS NULL`),
    tenantMobileUq: uniqueIndex("users_tenant_mobile_uq")
      .on(table.tenantId, table.mobile)
      .where(sql`mobile IS NOT NULL AND deleted_at IS NULL`),
    tenantIdx: index("users_tenant_idx").on(table.tenantId),
  })
);

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    code: varchar("code", { length: 64 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    isSystemTemplate: boolean("is_system_template").notNull().default(false),
  },
  (table) => ({
    tenantCodeUq: uniqueIndex("roles_tenant_code_uq").on(table.tenantId, table.code),
  })
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    roleId: uuid("role_id").references(() => roles.id, { onDelete: "cascade" }).notNull(),
    resource: varchar("resource", { length: 64 }).notNull(),
    action: permissionActionEnum("action").notNull(),
  },
  (table) => ({
    roleResActUq: uniqueIndex("role_permissions_uq").on(table.roleId, table.resource, table.action),
  })
);

export const userRoles = pgTable(
  "user_roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    roleId: uuid("role_id").references(() => roles.id, { onDelete: "cascade" }).notNull(),
    instituteId: uuid("institute_id").references(() => institutes.id, { onDelete: "cascade" }),
  },
  (table) => ({
    userRoleInstUq: uniqueIndex("user_roles_uq").on(table.userId, table.roleId, table.instituteId),
    userIdx: index("user_roles_user_idx").on(table.userId),
  })
);

export const draftRegistrations = pgTable("draft_registrations", {
  id: uuid("id").defaultRandom().primaryKey(),
  token: varchar("token", { length: 64 }).notNull().unique(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    instituteId: uuid("institute_id").references(() => institutes.id),
    accountType: accountTypeEnum("account_type").notNull(),
    status: approvalStatusEnum("status").notNull().default("PENDING"),
    submittedData: jsonb("submitted_data").$type<Record<string, unknown>>().notNull(),
    rejectionReason: text("rejection_reason"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => ({
    tenantStatusIdx: index("approval_requests_tenant_status_idx").on(table.tenantId, table.status),
  })
);

export const passwordResetRequests = pgTable(
  "password_reset_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    identifier: varchar("identifier", { length: 160 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("PENDING"),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => ({
    tenantStatusIdx: index("password_reset_requests_tenant_idx").on(table.tenantId, table.status),
  })
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id"),
    actorUserId: uuid("actor_user_id"),
    actorAccountType: varchar("actor_account_type", { length: 32 }),
    impersonatedBy: uuid("impersonated_by"),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: varchar("entity_id", { length: 80 }),
    oldValues: jsonb("old_values").$type<Record<string, unknown> | null>(),
    newValues: jsonb("new_values").$type<Record<string, unknown> | null>(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantCreatedIdx: index("audit_logs_tenant_created_idx").on(table.tenantId, table.createdAt),
    entityIdx: index("audit_logs_entity_idx").on(table.entityType, table.entityId),
  })
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    channel: varchar("channel", { length: 24 }).notNull().default("IN_APP"),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("SENT"),
    readAt: timestamp("read_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
  },
  (table) => ({
    tenantUserIdx: index("notifications_tenant_user_idx").on(table.tenantId, table.userId),
  })
);
