import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  employees,
  feePayments,
  institutes,
  placements,
  programs,
  results,
  students,
} from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AccreditationPage() {
  const ctx = await requireTenantSession();

  const [instList, studentList, empList, progList, paymentList, placementList, resultList] =
    await Promise.all([
      db
        .select()
        .from(institutes)
        .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
      db
        .select({ id: students.id, category: students.category })
        .from(students)
        .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt))),
      db
        .select({ id: employees.id, qualificationPhd: employees.qualificationPhd })
        .from(employees)
        .where(and(eq(employees.tenantId, ctx.tenantId), isNull(employees.deletedAt))),
      db
        .select({ id: programs.id })
        .from(programs)
        .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
      db
        .select({ amountPaise: feePayments.amountPaise })
        .from(feePayments)
        .where(and(eq(feePayments.tenantId, ctx.tenantId), isNull(feePayments.deletedAt))),
      db
        .select({ selectedCount: placements.selectedCount })
        .from(placements)
        .where(and(eq(placements.tenantId, ctx.tenantId), isNull(placements.deletedAt))),
      db
        .select({ resultStatus: results.resultStatus })
        .from(results)
        .where(and(eq(results.tenantId, ctx.tenantId), isNull(results.deletedAt))),
    ]);

  const totalFeesPaise = paymentList.reduce((s, p) => s + p.amountPaise, 0);
  const phdFacultyCount = empList.filter((e) => e.qualificationPhd).length;
  const totalPlaced = placementList.reduce((s, p) => s + p.selectedCount, 0);
  const passCount = resultList.filter((r) => r.resultStatus === "PASS").length;
  const passPct = resultList.length > 0 ? Math.round((passCount / resultList.length) * 100) : 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Executive KPIs &amp; NAAC / NIRF / AISHE</h1>
        <p className="text-sm text-slate-500">
          Consolidated cross-institute metrics auto-pulled from live ERP records for NAAC SSR/AQAR, NIRF, and AISHE.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Institutes / Colleges</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{instList.length}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Total Enrolled Students</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{studentList.length}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Total Fee Collection</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-600">{formatPaise(totalFeesPaise)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Result Pass Rate</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{passPct}%</CardContent>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>NAAC Criteria 1–7 Live Snapshot</CardTitle>
            <CardDescription>Auto-aggregated from Academics, HR, Placements &amp; Exams</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between py-1.5 border-b">
              <span>Criterion 1: Curricular Aspects (Active Programs)</span>
              <Badge>{progList.length}</Badge>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span>Criterion 2: Teaching-Learning (PhD Faculty)</span>
              <Badge>{phdFacultyCount} / {empList.length}</Badge>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span>Criterion 5: Student Progression (Placements)</span>
              <Badge variant="success">{totalPlaced} Placed</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AISHE &amp; Mandatory Disclosure</CardTitle>
            <CardDescription>Institute-wise AISHE codes &amp; NAAC grades</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {instList.map((inst) => (
              <div key={inst.id} className="flex justify-between py-1.5 border-b">
                <span>{inst.name}</span>
                <span className="font-mono text-xs text-slate-500">
                  AISHE: {inst.aisheCode || "Pending"} &bull; NAAC: {inst.naacGrade || "—"}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
