export const RBAC_RESOURCES = [
  "institutes",
  "users",
  "roles",
  "approvals",
  "password_resets",
  "academics",
  "timetable",
  "admissions",
  "consultants",
  "commissions",
  "students",
  "attendance",
  "lms",
  "exams",
  "results",
  "fees",
  "accounting",
  "hr_payroll",
  "hostel",
  "transport",
  "library",
  "inventory",
  "placement",
  "alumni",
  "front_office",
  "accreditation",
  "communications",
  "reports",
  "settings",
] as const;

export type RbacResource = (typeof RBAC_RESOURCES)[number];

export const RBAC_ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
] as const;

export type RbacAction = (typeof RBAC_ACTIONS)[number];

export interface PermissionGrant {
  resource: RbacResource;
  action: RbacAction;
  instituteId?: string | null;
}

export interface RoleTemplate {
  code: string;
  name: string;
  description: string;
  permissions: Array<{ resource: RbacResource; actions: RbacAction[] }>;
}

export const DEFAULT_ROLE_TEMPLATES: RoleTemplate[] = [
  {
    code: "PRINCIPAL",
    name: "Principal / Director",
    description: "Institute-level oversight across academics, admissions, fees, and staff.",
    permissions: [
      { resource: "students", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "academics", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "admissions", actions: ["view", "approve", "export"] },
      { resource: "fees", actions: ["view", "approve", "export"] },
      { resource: "exams", actions: ["view", "approve", "export"] },
      { resource: "results", actions: ["view", "approve", "export"] },
      { resource: "attendance", actions: ["view", "approve", "export"] },
      { resource: "hr_payroll", actions: ["view", "approve", "export"] },
      { resource: "approvals", actions: ["view", "approve"] },
      { resource: "reports", actions: ["view", "export"] },
    ],
  },
  {
    code: "HOD",
    name: "Head of Department (HOD)",
    description: "Department academics, timetable, elective approval, attendance & internal marks.",
    permissions: [
      { resource: "academics", actions: ["view", "create", "edit", "approve"] },
      { resource: "timetable", actions: ["view", "create", "edit"] },
      { resource: "students", actions: ["view", "edit"] },
      { resource: "attendance", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "lms", actions: ["view", "create", "edit"] },
      { resource: "exams", actions: ["view", "create", "edit", "approve"] },
    ],
  },
  {
    code: "FACULTY",
    name: "Faculty / Professor",
    description: "Timetable, student attendance marking, LMS materials, and marks entry.",
    permissions: [
      { resource: "academics", actions: ["view"] },
      { resource: "timetable", actions: ["view"] },
      { resource: "students", actions: ["view"] },
      { resource: "attendance", actions: ["view", "create", "edit"] },
      { resource: "lms", actions: ["view", "create", "edit", "delete"] },
      { resource: "exams", actions: ["view", "create", "edit"] },
    ],
  },
  {
    code: "ACCOUNTANT",
    name: "Accountant / Finance Officer",
    description: "Fee collection, receipts, refunds, consultant payouts, and accounting vouchers.",
    permissions: [
      { resource: "fees", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "accounting", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "commissions", actions: ["view", "create", "edit", "export"] },
      { resource: "students", actions: ["view"] },
      { resource: "reports", actions: ["view", "export"] },
    ],
  },
  {
    code: "ADMISSION_OFFICER",
    name: "Admission Officer / Counsellor",
    description: "Leads, applications, merit lists, document verification, and student conversion.",
    permissions: [
      { resource: "admissions", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "consultants", actions: ["view", "create", "edit"] },
      { resource: "students", actions: ["view", "create"] },
      { resource: "approvals", actions: ["view", "approve"] },
    ],
  },
  {
    code: "EXAM_CONTROLLER",
    name: "Controller of Examinations",
    description: "Exam schedules, admit cards, mark locks, grading, result processing & transcripts.",
    permissions: [
      { resource: "exams", actions: ["view", "create", "edit", "delete", "approve", "export"] },
      { resource: "results", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "students", actions: ["view"] },
      { resource: "academics", actions: ["view"] },
    ],
  },
  {
    code: "LIBRARIAN",
    name: "Librarian",
    description: "Library catalog, book issue/return, fines, and stock verification.",
    permissions: [
      { resource: "library", actions: ["view", "create", "edit", "delete", "export"] },
      { resource: "students", actions: ["view"] },
    ],
  },
  {
    code: "HR_MANAGER",
    name: "HR & Payroll Manager",
    description: "Employee master, leave approvals, attendance, salary structures & payroll runs.",
    permissions: [
      { resource: "hr_payroll", actions: ["view", "create", "edit", "approve", "export"] },
      { resource: "users", actions: ["view", "create", "edit"] },
      { resource: "password_resets", actions: ["view", "approve"] },
    ],
  },
];

export function hasPermission(
  accountType: string,
  grants: PermissionGrant[],
  resource: RbacResource,
  action: RbacAction,
  instituteId?: string | null
): boolean {
  if (accountType === "SUPER_ADMIN" || accountType === "DOOPER_ADMIN") {
    return true;
  }
  return grants.some((g) => {
    if (g.resource !== resource || g.action !== action) return false;
    if (!instituteId || !g.instituteId) return true;
    return g.instituteId === instituteId;
  });
}
