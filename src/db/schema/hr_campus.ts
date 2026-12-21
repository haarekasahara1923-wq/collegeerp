import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  bigint,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenantOwnedColumns } from "./helpers";
import { institutes, users } from "./core";
import { students } from "./academics";

export const employees = pgTable(
  "employees",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    userId: uuid("user_id").references(() => users.id),
    employeeCode: varchar("employee_code", { length: 32 }).notNull(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    employeeType: varchar("employee_type", { length: 32 }).notNull().default("TEACHING"),
    designation: varchar("designation", { length: 100 }).notNull(),
    qualificationPhd: boolean("qualification_phd").notNull().default(false),
    netSetQualified: boolean("net_set_qualified").notNull().default(false),
    basicPaise: bigint("basic_paise", { mode: "number" }).notNull().default(3000000),
    daPaise: bigint("da_paise", { mode: "number" }).notNull().default(1200000),
    hraPaise: bigint("hra_paise", { mode: "number" }).notNull().default(800000),
    specialAllowancePaise: bigint("special_allowance_paise", { mode: "number" }).notNull().default(500000),
    ifscCode: varchar("ifsc_code", { length: 16 }),
    bankAccountMasked: varchar("bank_account_masked", { length: 32 }),
    pan: varchar("pan", { length: 20 }),
    pfUan: varchar("pf_uan", { length: 24 }),
    status: varchar("status", { length: 24 }).notNull().default("ACTIVE"),
  },
  (table) => ({
    tenantCodeUq: uniqueIndex("employees_tenant_code_uq").on(table.tenantId, table.employeeCode),
  })
);

export const payrollRuns = pgTable(
  "payroll_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    monthYear: varchar("month_year", { length: 16 }).notNull(),
    totalGrossPaise: bigint("total_gross_paise", { mode: "number" }).notNull().default(0),
    totalDeductionsPaise: bigint("total_deductions_paise", { mode: "number" }).notNull().default(0),
    totalNetPaise: bigint("total_net_paise", { mode: "number" }).notNull().default(0),
    status: varchar("status", { length: 24 }).notNull().default("LOCKED"),
  },
  (table) => ({
    tenantIdx: index("payroll_runs_tenant_idx").on(table.tenantId),
  })
);

export const payslips = pgTable(
  "payslips",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    payrollRunId: uuid("payroll_run_id").references(() => payrollRuns.id).notNull(),
    employeeId: uuid("employee_id").references(() => employees.id).notNull(),
    grossPaise: bigint("gross_paise", { mode: "number" }).notNull(),
    pfEmployeePaise: bigint("pf_employee_paise", { mode: "number" }).notNull(),
    pfEmployerPaise: bigint("pf_employer_paise", { mode: "number" }).notNull(),
    esiEmployeePaise: bigint("esi_employee_paise", { mode: "number" }).notNull(),
    ptPaise: bigint("pt_paise", { mode: "number" }).notNull(),
    tds192Paise: bigint("tds_192_paise", { mode: "number" }).notNull(),
    lwpDays: integer("lwp_days").notNull().default(0),
    lwpDeductionPaise: bigint("lwp_deduction_paise", { mode: "number" }).notNull().default(0),
    netPayPaise: bigint("net_pay_paise", { mode: "number" }).notNull(),
  },
  (table) => ({
    runIdx: index("payslips_run_idx").on(table.payrollRunId),
  })
);

export const leaves = pgTable(
  "leaves",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    employeeId: uuid("employee_id").references(() => employees.id),
    userId: uuid("user_id").references(() => users.id),
    leaveType: varchar("leave_type", { length: 16 }).notNull().default("CL"),
    fromDate: varchar("from_date", { length: 16 }).notNull(),
    toDate: varchar("to_date", { length: 16 }).notNull(),
    days: integer("days").notNull().default(1),
    reason: text("reason"),
    status: varchar("status", { length: 24 }).notNull().default("PENDING"),
    rejectionReason: text("rejection_reason"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => ({
    tenantIdx: index("leaves_tenant_idx").on(table.tenantId),
  })
);

export const staffAttendance = pgTable(
  "staff_attendance",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    userId: uuid("user_id").references(() => users.id).notNull(),
    employeeId: uuid("employee_id").references(() => employees.id),
    attendanceDate: varchar("attendance_date", { length: 16 }).notNull(),
    inTime: timestamp("in_time", { withTimezone: true }),
    outTime: timestamp("out_time", { withTimezone: true }),
    status: varchar("status", { length: 24 }).notNull().default("PRESENT"), // PRESENT, APPROVED_LEAVE, LWP, ABSENT
    notes: text("notes"),
  },
  (table) => ({
    uq: uniqueIndex("staff_attendance_uq").on(table.tenantId, table.userId, table.attendanceDate),
  })
);

export const hostelRooms = pgTable(
  "hostel_rooms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    hostelName: varchar("hostel_name", { length: 120 }).notNull(),
    roomNumber: varchar("room_number", { length: 24 }).notNull(),
    capacity: integer("capacity").notNull().default(2),
    occupiedBeds: integer("occupied_beds").notNull().default(0),
    monthlyFeePaise: bigint("monthly_fee_paise", { mode: "number" }).notNull().default(500000),
  },
  (table) => ({
    tenantIdx: index("hostel_rooms_tenant_idx").on(table.tenantId),
  })
);

export const transportRoutes = pgTable(
  "transport_routes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    routeName: varchar("route_name", { length: 160 }).notNull(),
    vehicleNumber: varchar("vehicle_number", { length: 32 }).notNull(),
    driverName: varchar("driver_name", { length: 120 }).notNull(),
    monthlyFeePaise: bigint("monthly_fee_paise", { mode: "number" }).notNull().default(150000),
  },
  (table) => ({
    tenantIdx: index("transport_routes_tenant_idx").on(table.tenantId),
  })
);

export const libraryItems = pgTable(
  "library_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    accessionNumber: varchar("accession_number", { length: 40 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    author: varchar("author", { length: 160 }).notNull(),
    isbn: varchar("isbn", { length: 32 }),
    status: varchar("status", { length: 24 }).notNull().default("AVAILABLE"),
    issuedToStudentId: uuid("issued_to_student_id").references(() => students.id),
    dueDate: timestamp("due_date", { withTimezone: true }),
  },
  (table) => ({
    tenantIdx: index("library_items_tenant_idx").on(table.tenantId),
  })
);

export const inventoryItems = pgTable(
  "inventory_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    itemCode: varchar("item_code", { length: 40 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    category: varchar("category", { length: 64 }).notNull().default("LAB_ASSET"),
    quantity: integer("quantity").notNull().default(1),
    unitCostPaise: bigint("unit_cost_paise", { mode: "number" }).notNull().default(0),
  },
  (table) => ({
    tenantIdx: index("inventory_items_tenant_idx").on(table.tenantId),
  })
);

export const placements = pgTable(
  "placements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    companyName: varchar("company_name", { length: 160 }).notNull(),
    driveDate: varchar("drive_date", { length: 16 }).notNull(),
    packageLpaX100: integer("package_lpa_x100").notNull().default(450),
    selectedCount: integer("selected_count").notNull().default(0),
  },
  (table) => ({
    tenantIdx: index("placements_tenant_idx").on(table.tenantId),
  })
);

export const grievances = pgTable(
  "grievances",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id),
    category: varchar("category", { length: 32 }).notNull().default("GENERAL"),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description").notNull(),
    isConfidential: boolean("is_confidential").notNull().default(false),
    status: varchar("status", { length: 24 }).notNull().default("OPEN"),
  },
  (table) => ({
    tenantIdx: index("grievances_tenant_idx").on(table.tenantId),
  })
);
