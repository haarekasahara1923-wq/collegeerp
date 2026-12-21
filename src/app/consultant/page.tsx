import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import {
  commissionLedgerEntries,
  consultants,
  leads,
  programs,
  students,
  users,
} from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPaise } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ConsultantDashboardPage() {
  const ctx = await requireTenantSession();

  const [u] = await db
    .select({ email: users.email, mobile: users.mobile })
    .from(users)
    .where(eq(users.id, ctx.userId))
    .limit(1);

  const conditions = [eq(consultants.userId, ctx.userId)];
  if (u?.email) conditions.push(eq(consultants.email, u.email));
  if (u?.mobile) conditions.push(eq(consultants.phone, u.mobile));

  const [consultant] = await db
    .select()
    .from(consultants)
    .where(
      and(
        eq(consultants.tenantId, ctx.tenantId),
        or(...conditions),
        isNull(consultants.deletedAt)
      )
    )
    .limit(1);

  const [myLeads, myLedger, myStudents, progList] = await Promise.all([
    consultant
      ? db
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
      : Promise.resolve([]),
    consultant
      ? db
          .select()
          .from(commissionLedgerEntries)
          .where(
            and(
              eq(commissionLedgerEntries.tenantId, ctx.tenantId),
              eq(commissionLedgerEntries.consultantId, consultant.id)
            )
          )
          .orderBy(desc(commissionLedgerEntries.createdAt))
      : Promise.resolve([]),
    consultant
      ? db
          .select()
          .from(students)
          .where(
            and(
              eq(students.tenantId, ctx.tenantId),
              eq(students.consultantId, consultant.id),
              isNull(students.deletedAt)
            )
          )
          .orderBy(desc(students.createdAt))
      : Promise.resolve([]),
    db
      .select({ id: programs.id, name: programs.name })
      .from(programs)
      .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
  ]);

  const progMap = new Map(progList.map((p) => [p.id, p.name]));

  // Always compute Total, Paid, and Remaining Commission
  const totalCommissionPaise = myLedger.reduce((sum, e) => {
    if (e.entryType === "ACCRUAL" || e.entryType === "ADJUSTMENT" || e.entryType === "OPENING_BALANCE") {
      return sum + e.amountPaise;
    }
    if (e.entryType === "CLAWBACK") {
      return sum + e.amountPaise; // negative
    }
    return sum;
  }, 0);

  const paidCommissionPaise = myLedger.reduce((sum, e) => {
    if (e.entryType === "PAYOUT" || e.entryType === "TDS_DEDUCTION") {
      return sum + Math.abs(e.amountPaise);
    }
    return sum;
  }, 0);

  const remainingCommissionPaise = Math.max(0, totalCommissionPaise - paidCommissionPaise);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Consultant Partner Dashboard</h1>
          <p className="text-sm text-slate-500">
            Referral Code:{" "}
            <code className="font-mono font-semibold">{consultant?.referralCode ?? "Pending Linking"}</code>
            {consultant?.phone ? ` • Reg. Mobile: ${consultant.phone}` : ""}
          </p>
        </div>
        {consultant && (
          <div className="flex flex-wrap gap-2">
            <a href="/api/consultant/reports?type=ledger">
              <Button size="sm">Download My Commission Ledger PDF</Button>
            </a>
            <a href="/api/consultant/reports?type=students">
              <Button size="sm" variant="outline">Download Course-wise Referred Students PDF</Button>
            </a>
          </div>
        )}
      </div>

      {/* Always visible Total, Paid & Remaining Commission */}
      <div className="grid sm:grid-cols-4 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Total Commission</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-blue-600">{formatPaise(totalCommissionPaise)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Paid Commission</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-600">{formatPaise(paidCommissionPaise)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Remaining Commission</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-amber-600">{formatPaise(remainingCommissionPaise)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Referred Students / Leads</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{myStudents.length} / {myLeads.length}</CardContent>
        </Card>
      </div>

      {/* Course / Program-wise Referred Students */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">My Referred Students — Course / Program-wise ({myStudents.length})</CardTitle>
          {consultant && (
            <a href="/api/consultant/reports?type=students">
              <Button size="sm" variant="outline">Download Students PDF</Button>
            </a>
          )}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Course / Program</th>
                <th className="py-2 pr-4">Enrollment No.</th>
                <th className="py-2 pr-4">Student Name</th>
                <th className="py-2 pr-4">Mobile</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {myStudents.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-4 font-semibold">{progMap.get(s.programId) ?? "Program"}</td>
                  <td className="py-2 pr-4 font-mono text-xs">{s.enrollmentNumber}</td>
                  <td className="py-2 pr-4">{s.fullName}</td>
                  <td className="py-2 pr-4 font-mono text-xs">{s.mobile}</td>
                  <td className="py-2"><Badge variant="success">{s.lifecycleStatus}</Badge></td>
                </tr>
              ))}
              {myStudents.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-slate-500">No referred students admitted yet.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Commission Ledger */}
      <Card id="ledger">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">My Commission Ledger ({myLedger.length})</CardTitle>
          {consultant && (
            <a href="/api/consultant/reports?type=ledger">
              <Button size="sm" variant="outline">Download Ledger PDF</Button>
            </a>
          )}
        </CardHeader>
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
