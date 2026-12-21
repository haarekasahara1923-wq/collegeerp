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

export const degreeLevelEnum = pgEnum("degree_level", [
  "UG",
  "PG",
  "DIPLOMA",
  "PHD",
  "CERTIFICATE",
]);

export const courseTypeEnum = pgEnum("course_type", [
  "CORE",
  "DSE",
  "GE",
  "SEC",
  "AECC",
  "VAC",
  "OPEN_ELECTIVE",
  "MULTIDISCIPLINARY",
  "VOCATIONAL",
  "INTERNSHIP",
  "PROJECT",
]);

export const studentLifecycleEnum = pgEnum("student_lifecycle", [
  "APPLICANT",
  "ADMITTED",
  "ENROLLED",
  "ACTIVE",
  "DETAINED",
  "PASSED_OUT",
  "ALUMNI",
  "DROPPED",
  "TRANSFERRED",
]);

export const academicYears = pgTable(
  "academic_years",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    name: varchar("name", { length: 40 }).notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
    isCurrent: boolean("is_current").notNull().default(false),
  },
  (table) => ({
    tenantIdx: index("academic_years_tenant_idx").on(table.tenantId),
  })
);

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    hodUserId: uuid("hod_user_id").references(() => users.id),
  },
  (table) => ({
    tenantInstCodeUq: uniqueIndex("departments_uq").on(
      table.tenantId,
      table.instituteId,
      table.code
    ),
  })
);

export const programs = pgTable(
  "programs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    departmentId: uuid("department_id").references(() => departments.id),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    degreeLevel: degreeLevelEnum("degree_level").notNull().default("UG"),
    durationYears: integer("duration_years").notNull().default(3),
    totalSemesters: integer("total_semesters").notNull().default(6),
    nepMultipleExit: boolean("nep_multiple_exit").notNull().default(true),
    minCreditsRequired: integer("min_credits_required").notNull().default(120),
    minAttendancePct: integer("min_attendance_pct").notNull().default(75),
    standardFeePaise: bigint("standard_fee_paise", { mode: "number" }).notNull().default(0),
  },
  (table) => ({
    tenantInstCodeUq: uniqueIndex("programs_uq").on(
      table.tenantId,
      table.instituteId,
      table.code
    ),
  })
);

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    programId: uuid("program_id").references(() => programs.id),
    semesterNumber: integer("semester_number").notNull().default(1),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    courseType: courseTypeEnum("course_type").notNull().default("CORE"),
    credits: integer("credits").notNull().default(4),
    lectureHours: integer("lecture_hours").notNull().default(3),
    tutorialHours: integer("tutorial_hours").notNull().default(1),
    practicalHours: integer("practical_hours").notNull().default(0),
    internalMaxMarks: integer("internal_max_marks").notNull().default(30),
    externalMaxMarks: integer("external_max_marks").notNull().default(70),
    practicalMaxMarks: integer("practical_max_marks").notNull().default(0),
    minPassMarks: integer("min_pass_marks").notNull().default(40),
    syllabusJson: jsonb("syllabus_json").$type<Record<string, unknown>>().default({}),
  },
  (table) => ({
    tenantInstCodeUq: uniqueIndex("courses_uq").on(
      table.tenantId,
      table.instituteId,
      table.code
    ),
  })
);

export const sections = pgTable(
  "sections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    programId: uuid("program_id").references(() => programs.id).notNull(),
    semesterNumber: integer("semester_number").notNull().default(1),
    name: varchar("name", { length: 32 }).notNull(),
    capacity: integer("capacity").notNull().default(60),
  },
  (table) => ({
    tenantIdx: index("sections_tenant_idx").on(table.tenantId),
  })
);

export const academicCalendarEvents = pgTable(
  "academic_calendar_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id),
    title: varchar("title", { length: 160 }).notNull(),
    eventType: varchar("event_type", { length: 40 }).notNull().default("EVENT"),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
  },
  (table) => ({
    tenantIdx: index("calendar_events_tenant_idx").on(table.tenantId),
  })
);

export const timetableSlots = pgTable(
  "timetable_slots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    sectionId: uuid("section_id").references(() => sections.id).notNull(),
    courseId: uuid("course_id").references(() => courses.id).notNull(),
    facultyUserId: uuid("faculty_user_id").references(() => users.id).notNull(),
    dayOfWeek: integer("day_of_week").notNull(), // 1=Mon..6=Sat
    periodNumber: integer("period_number").notNull(),
    startTime: varchar("start_time", { length: 16 }).notNull(),
    endTime: varchar("end_time", { length: 16 }).notNull(),
    roomNumber: varchar("room_number", { length: 32 }).notNull(),
  },
  (table) => ({
    tenantIdx: index("timetable_tenant_idx").on(table.tenantId),
  })
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    userId: uuid("user_id").references(() => users.id),
    programId: uuid("program_id").references(() => programs.id).notNull(),
    sectionId: uuid("section_id").references(() => sections.id),
    currentSemester: integer("current_semester").notNull().default(1),
    enrollmentNumber: varchar("enrollment_number", { length: 64 }).notNull(),
    admissionDate: varchar("admission_date", { length: 16 }),
    academicSession: varchar("academic_session", { length: 32 }),
    registrationNumber: varchar("registration_number", { length: 64 }),
    universityEnrollmentNo: varchar("university_enrollment_no", { length: 64 }),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    fatherName: varchar("father_name", { length: 160 }),
    motherName: varchar("mother_name", { length: 160 }),
    dob: varchar("dob", { length: 16 }),
    gender: varchar("gender", { length: 20 }),
    address: text("address"),
    category: varchar("category", { length: 32 }).default("GENERAL"),
    abcId: varchar("abc_id", { length: 32 }),
    samagraId: varchar("samagra_id", { length: 32 }),
    panNumber: varchar("pan_number", { length: 20 }),
    aadhaarEncrypted: text("aadhaar_encrypted"),
    aadhaarMasked: varchar("aadhaar_masked", { length: 24 }),
    mobile: varchar("mobile", { length: 20 }).notNull(),
    whatsappNo: varchar("whatsapp_no", { length: 20 }),
    email: varchar("email", { length: 160 }),
    bankName: varchar("bank_name", { length: 120 }),
    bankAccountNo: varchar("bank_account_no", { length: 40 }),
    ifscCode: varchar("ifsc_code", { length: 20 }),
    documentsJson: jsonb("documents_json").$type<Record<string, { name: string; mimeType: string; dataUrl: string }>>().default({}),
    guardianName: varchar("guardian_name", { length: 160 }),
    guardianMobile: varchar("guardian_mobile", { length: 20 }),
    bloodGroup: varchar("blood_group", { length: 8 }),
    isBlocked: boolean("is_blocked").notNull().default(false),
    lifecycleStatus: studentLifecycleEnum("lifecycle_status").notNull().default("ACTIVE"),
    consultantId: uuid("consultant_id"),
    mentorUserId: uuid("mentor_user_id").references(() => users.id),
  },
  (table) => ({
    tenantEnrollUq: uniqueIndex("students_tenant_enroll_uq").on(
      table.tenantId,
      table.enrollmentNumber
    ),
    tenantInstIdx: index("students_tenant_inst_idx").on(table.tenantId, table.instituteId),
  })
);

export const studentCertificates = pgTable(
  "student_certificates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    studentId: uuid("student_id").references(() => students.id).notNull(),
    certificateType: varchar("certificate_type", { length: 32 }).notNull(),
    serialNumber: varchar("serial_number", { length: 64 }).notNull(),
    verifyToken: varchar("verify_token", { length: 64 }).notNull().unique(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantIdx: index("student_certs_tenant_idx").on(table.tenantId),
  })
);
