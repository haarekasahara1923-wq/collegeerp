import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenantOwnedColumns } from "./helpers";
import { institutes, users } from "./core";
import { courses, programs, students } from "./academics";

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    studentId: uuid("student_id").references(() => students.id).notNull(),
    courseId: uuid("course_id").references(() => courses.id).notNull(),
    facultyUserId: uuid("faculty_user_id").references(() => users.id),
    attendanceDate: varchar("attendance_date", { length: 16 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("PRESENT"),
  },
  (table) => ({
    studentCourseIdx: index("attendance_student_course_idx").on(
      table.tenantId,
      table.studentId,
      table.courseId
    ),
  })
);

export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    courseId: uuid("course_id").references(() => courses.id).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    maxMarks: integer("max_marks").notNull().default(20),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
  },
  (table) => ({
    tenantIdx: index("assignments_tenant_idx").on(table.tenantId),
  })
);

export const notices = pgTable(
  "notices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body").notNull(),
    targetAudience: varchar("target_audience", { length: 32 }).notNull().default("ALL"),
  },
  (table) => ({
    tenantIdx: index("notices_tenant_idx").on(table.tenantId),
  })
);

export const exams = pgTable(
  "exams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    instituteId: uuid("institute_id").references(() => institutes.id).notNull(),
    programId: uuid("program_id").references(() => programs.id).notNull(),
    semesterNumber: integer("semester_number").notNull().default(1),
    examType: varchar("exam_type", { length: 32 }).notNull().default("END_SEM"),
    name: varchar("name", { length: 160 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("SCHEDULED"),
  },
  (table) => ({
    tenantIdx: index("exams_tenant_idx").on(table.tenantId),
  })
);

export const marks = pgTable(
  "marks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    examId: uuid("exam_id").references(() => exams.id).notNull(),
    studentId: uuid("student_id").references(() => students.id).notNull(),
    courseId: uuid("course_id").references(() => courses.id).notNull(),
    internalMarks: integer("internal_marks").notNull().default(0),
    externalMarks: integer("external_marks").notNull().default(0),
    practicalMarks: integer("practical_marks").notNull().default(0),
    totalMarks: integer("total_marks").notNull().default(0),
    gradeLetter: varchar("grade_letter", { length: 8 }).notNull().default("P"),
    gradePoint: integer("grade_point").notNull().default(4),
    isAbsent: boolean("is_absent").notNull().default(false),
    isLocked: boolean("is_locked").notNull().default(false),
  },
  (table) => ({
    uq: uniqueIndex("marks_exam_student_course_uq").on(
      table.examId,
      table.studentId,
      table.courseId
    ),
  })
);

export const results = pgTable(
  "results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    examId: uuid("exam_id").references(() => exams.id).notNull(),
    studentId: uuid("student_id").references(() => students.id).notNull(),
    semesterNumber: integer("semester_number").notNull(),
    totalCredits: integer("total_credits").notNull(),
    earnedCredits: integer("earned_credits").notNull(),
    sgpaX100: integer("sgpa_x100").notNull(),
    cgpaX100: integer("cgpa_x100").notNull(),
    resultStatus: varchar("result_status", { length: 24 }).notNull().default("PASS"),
    verifyToken: varchar("verify_token", { length: 64 }).notNull().unique(),
    publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    uq: uniqueIndex("results_exam_student_uq").on(table.examId, table.studentId),
  })
);

export const universityMarksheets = pgTable(
  "university_marksheets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ...tenantOwnedColumns,
    studentId: uuid("student_id").references(() => students.id).notNull(),
    enrollmentNumber: varchar("enrollment_number", { length: 64 }).notNull(),
    studentName: varchar("student_name", { length: 160 }).notNull(),
    semesterLabel: varchar("semester_label", { length: 64 }).notNull().default("Sem 1"),
    receivingDate: varchar("receiving_date", { length: 16 }),
    deliveredDate: varchar("delivered_date", { length: 16 }),
    deliveredToName: varchar("delivered_to_name", { length: 160 }),
    deliveredToMobile: varchar("delivered_to_mobile", { length: 20 }),
    fileName: varchar("file_name", { length: 255 }),
    fileMimeType: varchar("file_mime_type", { length: 100 }),
    fileDataUrl: text("file_data_url"),
  },
  (table) => ({
    studentIdx: index("univ_marksheets_student_idx").on(table.tenantId, table.studentId),
  })
);
