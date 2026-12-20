import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PortalShell, type NavItem } from "@/components/layout/portal-shell";

const STUDENT_NAV: NavItem[] = [
  { label: "Dashboard & Overview", labelHi: "डैशबोर्ड", href: "/student" },
  { label: "Attendance & Notices", labelHi: "उपस्थिति", href: "/student#attendance" },
  { label: "Fees & Receipts", labelHi: "शुल्क", href: "/student#fees" },
  { label: "Results & Marksheets", labelHi: "परिणाम", href: "/student#results" },
];

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (
    session.user.accountType !== "STUDENT" &&
    session.user.accountType !== "GUARDIAN"
  ) {
    redirect("/dashboard");
  }

  return (
    <PortalShell
      portalTitle="Student & Parent Portal"
      portalSubtitle={
        session.user.accountType === "GUARDIAN" ? "Guardian View" : "Student View"
      }
      userName={session.user.fullName}
      userRole={session.user.accountType}
      navItems={STUDENT_NAV}
    >
      {children}
    </PortalShell>
  );
}
