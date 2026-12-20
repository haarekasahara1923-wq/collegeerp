import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PortalShell, type NavItem } from "@/components/layout/portal-shell";

const CONSULTANT_NAV: NavItem[] = [
  { label: "Dashboard & Leads", href: "/consultant" },
  { label: "Commission Ledger", href: "/consultant#ledger" },
];

export default async function ConsultantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.accountType !== "CONSULTANT") redirect("/dashboard");

  return (
    <PortalShell
      portalTitle="Consultant Portal"
      portalSubtitle="Admission Partner"
      userName={session.user.fullName}
      userRole="CONSULTANT"
      navItems={CONSULTANT_NAV}
    >
      {children}
    </PortalShell>
  );
}
