import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  const ctx = await requireTenantSession();
  const logs = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.tenantId, ctx.tenantId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Immutable Audit Log</h1>
        <p className="text-sm text-slate-500">
          Recent 100 security, registration, fee, and administrative actions for your institution.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity Trail</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Timestamp</th>
                <th className="py-2 pr-4">Actor Type</th>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Entity</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td className="py-2.5 pr-4">{log.actorAccountType || "SYSTEM"}</td>
                  <td className="py-2.5 pr-4 font-mono font-semibold">{log.action}</td>
                  <td className="py-2.5 pr-4">{log.entityType}</td>
                  <td className="py-2.5 text-slate-500">
                    {log.newValues ? JSON.stringify(log.newValues) : "—"}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No audit entries yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
