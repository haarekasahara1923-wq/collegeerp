import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PortalShell, type NavItem } from "@/components/layout/portal-shell";
import type { RbacResource } from "@/lib/rbac";

const RESOURCE_TO_NAV: Array<{ resource: RbacResource; item: NavItem }> = [
  { resource: "academics", item: { label: "Academics", href: "/admin/academics" } },
  { resource: "students", item: { label: "Students (SIS)", href: "/admin/students" } },
  { resource: "admissions", item: { label: "Admissions", href: "/admin/admissions" } },
  { resource: "consultants", item: { label: "Consultants", href: "/admin/consultants" } },
  { resource: "fees", item: { label: "Fees & Receipts", href: "/admin/fees" } },
  { resource: "accounting", item: { label: "Accounting", href: "/admin/accounting" } },
  { resource: "attendance", item: { label: "Attendance & LMS", href: "/admin/attendance" } },
  { resource: "exams", item: { label: "Exams & Results", href: "/admin/exams" } },
  { resource: "hr_payroll", item: { label: "HR & Payroll", href: "/admin/hr" } },
];

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.accountType !== "STAFF") redirect("/dashboard");

  const allowedResources = new Set(
    (session.user.permissions ?? []).map((p) => p.resource)
  );

  const navItems: NavItem[] = [
    { label: "Staff Dashboard", labelHi: "स्टाफ डैशबोर्ड", href: "/staff" },
    ...RESOURCE_TO_NAV.filter((r) => allowedResources.has(r.resource)).map(
      (r) => r.item
    ),
  ];

  return (
    <PortalShell
      portalTitle="Staff Portal"
      portalSubtitle="Role-Based Workspace"
      userName={session.user.fullName}
      userRole="STAFF"
      navItems={navItems}
    >
      {children}
    </PortalShell>
  );
}
