import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { commissionLedgerEntries, consultants, leads } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ConsultantDashboardPage() {
  const ctx = await requireTenantSession();

  const [consultant] = await db
    .select()
    .from(consultants)
    .where(and(eq(consultants.tenantId, ctx.tenantId), eq(consultants.userId, ctx.userId)))
    .limit(1);

  const myLeads = consultant
    ? await db
        .select()
        .from(leads)
        .where(
          and(
            eq(leads.tenantId, ctx.tenantId),
            eq(leads.consultantId, consultant.id),
            isNull(leads.deletedAt)
          )
        )
        .orderBy(desc(leads.createdAt))
    : [];

  const myLedger = consultant
    ? await db
        .select()
        .from(commissionLedgerEntries)
        .where(
          and(
            eq(commissionLedgerEntries.tenantId, ctx.tenantId),
            eq(commissionLedgerEntries.consultantId, consultant.id)
          )
        )
        .orderBy(desc(commissionLedgerEntries.createdAt))
    : [];

  const currentBalance = myLedger[0]?.runningBalancePaise ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Consultant Partner Dashboard</h1>
        <p className="text-sm text-slate-500">
          Referral Code:{" "}
          <code className="font-mono font-semibold">{consultant?.referralCode ?? "Pending Linking"}</code>
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">My Leads</CardTitle></CardHeader>
          <CardContent className="text-3xl font-bold">{myLeads.length}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Payable Balance</CardTitle></CardHeader>
          <CardContent className="text-3xl font-bold text-emerald-600">{formatPaise(currentBalance)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Ledger Entries</CardTitle></CardHeader>
          <CardContent className="text-3xl font-bold">{myLedger.length}</CardContent>
        </Card>
      </div>

      <Card id="ledger">
        <CardHeader><CardTitle>Commission Ledger</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Balance</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Narration</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {myLedger.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 pr-4 font-mono text-xs">{e.entryType}</td>
                  <td className="py-2 pr-4">{formatPaise(e.amountPaise)}</td>
                  <td className="py-2 pr-4">{formatPaise(e.runningBalancePaise)}</td>
                  <td className="py-2 pr-4"><Badge>{e.status}</Badge></td>
                  <td className="py-2 text-xs text-slate-500">{e.narration}</td>
                </tr>
              ))}
              {myLedger.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-slate-500">No commission entries yet.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
