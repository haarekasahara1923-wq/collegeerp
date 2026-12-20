import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  attendanceRecords,
  feeDemands,
  notices,
  results,
  students,
} from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const ctx = await requireTenantSession();

  const [student] = await db
    .select()
    .from(students)
    .where(
      and(
        eq(students.tenantId, ctx.tenantId),
        eq(students.userId, ctx.userId),
        isNull(students.deletedAt)
      )
    )
    .limit(1);

  const [demands, resList, attList, noticeList] = await Promise.all([
    student
      ? db
          .select()
          .from(feeDemands)
          .where(and(eq(feeDemands.tenantId, ctx.tenantId), eq(feeDemands.studentId, student.id)))
      : Promise.resolve([]),
    student
      ? db
          .select()
          .from(results)
          .where(and(eq(results.tenantId, ctx.tenantId), eq(results.studentId, student.id)))
      : Promise.resolve([]),
    student
      ? db
          .select()
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.tenantId, ctx.tenantId),
              eq(attendanceRecords.studentId, student.id)
            )
          )
      : Promise.resolve([]),
    db
      .select()
      .from(notices)
      .where(and(eq(notices.tenantId, ctx.tenantId), isNull(notices.deletedAt)))
      .orderBy(desc(notices.createdAt))
      .limit(5),
  ]);

  const presentCount = attList.filter((a) => a.status === "PRESENT").length;
  const attPct = attList.length > 0 ? Math.round((presentCount / attList.length) * 100) : 100;
  const totalDuePaise = demands.reduce(
    (s, d) => s + Math.max(0, d.totalAmountPaise - d.concessionPaise - d.paidAmountPaise),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">
            {ctx.accountType === "GUARDIAN" ? "Parent / Guardian Portal" : "Student Portal"}
          </h1>
          <p className="text-sm text-slate-500">
            {student
              ? `${student.fullName} • ${student.enrollmentNumber} • Sem ${student.currentSemester}`
              : `Signed in as ${ctx.fullName}`}
          </p>
        </div>
        <Badge>{ctx.accountType === "GUARDIAN" ? "Guardian Mode" : "Student Mode"}</Badge>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <Card id="attendance">
          <CardHeader><CardTitle className="text-sm text-slate-500">Attendance</CardTitle></CardHeader>
          <CardContent className="text-3xl font-bold">{attPct}%</CardContent>
        </Card>
        <Card id="fees">
          <CardHeader><CardTitle className="text-sm text-slate-500">Pending Fee Dues</CardTitle></CardHeader>
          <CardContent className="text-3xl font-bold text-amber-600">
            {formatPaise(totalDuePaise)}
          </CardContent>
        </Card>
        <Card id="results">
          <CardHeader><CardTitle className="text-sm text-slate-500">Latest SGPA</CardTitle></CardHeader>
          <CardContent className="text-3xl font-bold text-emerald-600">
            {resList[0] ? (resList[0].sgpaX100 / 100).toFixed(2) : "—"}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Recent Notices &amp; Circulars</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {noticeList.map((n) => (
            <div key={n.id} className="p-3 rounded-lg border">
              <div className="font-semibold">{n.title}</div>
              <div className="text-xs text-slate-500 mt-1">{n.body}</div>
            </div>
          ))}
          {noticeList.length === 0 && (
            <p className="text-slate-500 text-sm">No notices published yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
