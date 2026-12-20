import Link from "next/link";
import { requireTenantSession } from "@/lib/tenant-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function StaffDashboardPage() {
  const ctx = await requireTenantSession();
  const uniqueResources = Array.from(
    new Set(ctx.permissions.map((p) => p.resource))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Welcome, {ctx.fullName}</h1>
        <p className="text-sm text-slate-500">
          Your Staff Portal displays only the modules permitted by your assigned roles.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Assigned Module Permissions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {uniqueResources.length === 0 && (
            <p className="text-sm text-slate-500">
              No module permissions assigned yet. Contact your College Super Admin.
            </p>
          )}
          {uniqueResources.map((res) => (
            <Badge key={res}>{res.replace(/_/g, " ").toUpperCase()}</Badge>
          ))}
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-3 gap-4">
        {uniqueResources.includes("attendance") && (
          <Link href="/admin/attendance" className="block">
            <Card className="hover:border-blue-500 transition-colors">
              <CardHeader><CardTitle className="text-base">Mark Attendance</CardTitle></CardHeader>
              <CardContent className="text-xs text-slate-500">Open attendance &amp; LMS notices</CardContent>
            </Card>
          </Link>
        )}
        {uniqueResources.includes("exams") && (
          <Link href="/admin/exams" className="block">
            <Card className="hover:border-blue-500 transition-colors">
              <CardHeader><CardTitle className="text-base">Exams &amp; Marks</CardTitle></CardHeader>
              <CardContent className="text-xs text-slate-500">Enter marks &amp; view results</CardContent>
            </Card>
          </Link>
        )}
        {uniqueResources.includes("fees") && (
          <Link href="/admin/fees" className="block">
            <Card className="hover:border-blue-500 transition-colors">
              <CardHeader><CardTitle className="text-base">Fee Collection</CardTitle></CardHeader>
              <CardContent className="text-xs text-slate-500">Record payments &amp; receipts</CardContent>
            </Card>
          </Link>
        )}
      </div>
    </div>
  );
}
