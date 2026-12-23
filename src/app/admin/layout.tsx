import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { institutes, tenants } from "@/db/schema";
import { PortalShell, type NavItem } from "@/components/layout/portal-shell";
import { AdminQuickSwitchBar } from "@/components/layout/admin-quick-switch-bar";

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard & College ID", labelHi: "डैशबोर्ड", href: "/admin" },
  { label: "College Profile", labelHi: "कॉलेज प्रोफ़ाइल", href: "/admin/college-profile" },
  { label: "Institutes / Colleges", labelHi: "संस्थान", href: "/admin/institutes" },
  { label: "Users, Approvals & Resets", labelHi: "उपयोगकर्ता", href: "/admin/users" },
  { label: "Roles & Permissions", labelHi: "भूमिकाएँ", href: "/admin/roles" },
  { label: "Academics & Timetable", labelHi: "अकादमिक", href: "/admin/academics" },
  { label: "Student Information (SIS)", labelHi: "छात्र सूचना", href: "/admin/students" },
  { label: "Admissions & CRM", labelHi: "प्रवेश", href: "/admin/admissions" },
  { label: "Consultants & Commissions", labelHi: "कंसल्टेंट", href: "/admin/consultants" },
  { label: "Fee Management", labelHi: "शुल्क", href: "/admin/fees" },
  { label: "Expenses", labelHi: "खर्च", href: "/admin/expenses" },
  { label: "Profit & Loss A/c", labelHi: "लाभ-हानि", href: "/admin/profit-loss" },
  { label: "Accounting & GL", labelHi: "लेखांकन", href: "/admin/accounting" },
  { label: "Attendance & LMS", labelHi: "उपस्थिति", href: "/admin/attendance" },
  { label: "Exams & Results", labelHi: "परीक्षा", href: "/admin/exams" },
  { label: "Marksheets", labelHi: "अंकसूची", href: "/admin/marksheets" },
  { label: "No Dues Certificate", labelHi: "नो ड्यूज़ प्रमाणपत्र", href: "/admin/no-dues" },
  { label: "HR & Payroll", labelHi: "वेतन", href: "/admin/hr" },
  { label: "Staff Attendance & Leaves", labelHi: "स्टाफ उपस्थिति", href: "/admin/staff-attendance" },
  { label: "Campus Operations", labelHi: "कैंपस", href: "/admin/campus" },
  { label: "Inventory & Stock Register", labelHi: "इन्वेंटरी और स्टॉक रजिस्टर", href: "/admin/inventory" },
  { label: "Accreditation (NAAC/NIRF)", labelHi: "मान्यता", href: "/admin/accreditation" },
  { label: "Communications", labelHi: "संचार", href: "/admin/communications" },
  { label: "Settings & Export", labelHi: "सेटिंग्स", href: "/admin/settings" },
  { label: "Audit Log", labelHi: "ऑडिट लॉग", href: "/admin/audit" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  if (session.user.accountType !== "SUPER_ADMIN") {
    redirect("/dashboard");
  }

  let tenantName = "CollegeOS";
  let tenantCode: string | null = null;
  let colleges: Array<{ id: string; name: string; shortName: string; instituteCode: string }> = [];
  if (session.user.tenantId) {
    const [[tenant], instList] = await Promise.all([
      db
        .select({ name: tenants.name, tenantCode: tenants.tenantCode })
        .from(tenants)
        .where(eq(tenants.id, session.user.tenantId))
        .limit(1),
      db
        .select({
          id: institutes.id,
          name: institutes.name,
          shortName: institutes.shortName,
          instituteCode: institutes.instituteCode,
        })
        .from(institutes)
        .where(
          and(
            eq(institutes.tenantId, session.user.tenantId),
            isNull(institutes.deletedAt)
          )
        ),
    ]);
    if (tenant) {
      tenantName = tenant.name;
      tenantCode = tenant.tenantCode;
    }
    colleges = instList;
  }

  return (
    <PortalShell
      portalTitle={tenantName}
      portalSubtitle="Super Admin Portal"
      userName={session.user.fullName}
      userRole="SUPER ADMIN"
      collegeId={tenantCode}
      navItems={ADMIN_NAV}
    >
      <AdminQuickSwitchBar colleges={colleges} />
      {children}
    </PortalShell>
  );
}
