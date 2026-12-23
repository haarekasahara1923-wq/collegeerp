import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  attendanceRecords,
  feeDemands,
  feeLedgerEntries,
  feePayments,
  notices,
  programs,
  results,
  students,
} from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { getCollegeBranding } from "@/lib/pdf-branding";
import { isBirthdayToday } from "@/lib/birthday-pdf";
import { BirthdayWishCard } from "@/components/ui/birthday-wish-card";
import { evaluateStudentNoDues } from "@/lib/no-dues";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  const [demands, payments, ledger, resList, attList, noticeList, branding, progRow, noDuesEval] = await Promise.all([
    student
      ? db
          .select()
          .from(feeDemands)
          .where(and(eq(feeDemands.tenantId, ctx.tenantId), eq(feeDemands.studentId, student.id)))
      : Promise.resolve([]),
    student
      ? db
          .select()
          .from(feePayments)
          .where(and(eq(feePayments.tenantId, ctx.tenantId), eq(feePayments.studentId, student.id)))
          .orderBy(desc(feePayments.paidAt))
      : Promise.resolve([]),
    student
      ? db
          .select()
          .from(feeLedgerEntries)
          .where(
            and(
              eq(feeLedgerEntries.tenantId, ctx.tenantId),
              eq(feeLedgerEntries.studentId, student.id)
            )
          )
          .orderBy(desc(feeLedgerEntries.createdAt))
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
    getCollegeBranding(ctx.tenantId, student?.instituteId ?? null),
    student
      ? db
          .select({ name: programs.name })
          .from(programs)
          .where(eq(programs.id, student.programId))
          .limit(1)
      : Promise.resolve([]),
    student ? evaluateStudentNoDues(ctx.tenantId, student.id) : Promise.resolve(null),
  ]);

  const studentDocs = (student?.documentsJson ?? {}) as Record<
    string,
    { dataUrl?: string }
  >;
  const studentPhotoUrl = studentDocs["Photo"]?.dataUrl ?? null;
  const programName = progRow[0]?.name ?? "Program";
  const bdayStatus = isBirthdayToday(student?.dob);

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

      {student && bdayStatus.isToday && (
        <BirthdayWishCard
          userId={ctx.userId}
          todayStr={bdayStatus.todayStr}
          recipientName={student.fullName}
          roleLabel="Dear Student"
          subDetail={`${programName} (Sem ${student.currentSemester}) • Enroll: ${student.enrollmentNumber}`}
          branding={branding}
        />
      )}

      <div className="grid sm:grid-cols-3 gap-4">
        <Card id="attendance">
          <CardHeader><CardTitle className="text-sm text-slate-500">Attendance</CardTitle></CardHeader>
          <CardContent className="text-3xl font-bold">{attPct}%</CardContent>
        </Card>
        <Card id="fees">
          <CardHeader><CardTitle className="text-sm text-slate-500">Remaining Fee Balance</CardTitle></CardHeader>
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

      {/* Digital College ID Card (Real-time) */}
      {student && noDuesEval && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">No Dues Certificate Status</CardTitle>
              <p className="text-xs text-slate-500">
                Real-time clearance status from Fee Ledger &amp; Required Documents (TC / Migration).
              </p>
            </div>
            {noDuesEval.allDuesCleared &&
            (noDuesEval.noDuesCertificateId || noDuesEval.publishedToPortal) ? (
              <a href={`/api/students/${student.id}/no-dues`}>
                <Button size="sm">Download No Dues Certificate (PDF)</Button>
              </a>
            ) : (
              <Badge variant={noDuesEval.allDuesCleared ? "success" : "danger"}>
                {noDuesEval.allDuesCleared ? "All Dues Cleared" : "Dues Pending"}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="text-xs space-y-2">
            {!noDuesEval.allDuesCleared ? (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 text-red-700 dark:text-red-300 space-y-1">
                <div className="font-semibold">
                  No Dues Certificate cannot be generated until the following dues are cleared:
                </div>
                <ul className="list-disc list-inside">
                  {noDuesEval.duesList.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            ) : noDuesEval.noDuesCertificateId || noDuesEval.publishedToPortal ? (
              <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300">
                Your No Dues Certificate ({noDuesEval.noDuesSerialNumber || "Generated"}) is ready. Click above to download PDF.
              </div>
            ) : (
              <div className="p-3 rounded-lg border bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                All your fee and document dues are cleared! Once College Administration generates/publishes your No Dues Certificate, you can download it here.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Digital College ID Card (Real-time) */}
      {student && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">My College ID Card</CardTitle>
              <p className="text-xs text-slate-500">
                Standard CR80 ID Card (85.6mm × 54mm) with official college branding.
              </p>
            </div>
            <a href={`/api/students/${student.id}/id-card`}>
              <Button size="sm">Download ID Card (PDF)</Button>
            </a>
          </CardHeader>
          <CardContent>
            <div className="max-w-md rounded-xl overflow-hidden border shadow-md bg-white dark:bg-slate-950">
              <div className="bg-blue-950 text-white px-4 py-2.5 border-b-2 border-amber-400 flex items-center gap-3">
                {branding.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={branding.logoUrl}
                    alt="College Logo"
                    className="h-10 w-10 rounded bg-white object-contain p-0.5 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{branding.name}</div>
                  {branding.addressLine && (
                    <div className="text-[10px] text-blue-200 truncate">{branding.addressLine}</div>
                  )}
                  {(branding.regNo || branding.phone) && (
                    <div className="text-[10px] text-amber-300 truncate">
                      {branding.regNo ? `Reg: ${branding.regNo}` : ""}
                      {branding.regNo && branding.phone ? " • " : ""}
                      {branding.phone ? `Ph: ${branding.phone}` : ""}
                    </div>
                  )}
                </div>
              </div>
              <div className="p-4 flex gap-4 items-center">
                <div className="h-24 w-20 rounded border-2 border-blue-900/30 bg-slate-100 dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                  {studentPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={studentPhotoUrl}
                      alt={student.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] font-bold text-slate-400 text-center">
                      STUDENT<br />PHOTO
                    </span>
                  )}
                </div>
                <div className="min-w-0 space-y-1 text-xs">
                  <div className="inline-block px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-200 text-[10px] font-bold">
                    STUDENT ID CARD {student.academicSession ? `• ${student.academicSession}` : ""}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {student.fullName}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 truncate">
                    <span className="font-semibold">Father&apos;s Name:</span> {student.fatherName || "—"}
                  </div>
                  <div className="font-mono font-bold text-blue-800 dark:text-blue-300">
                    Enroll No: {student.enrollmentNumber}
                  </div>
                  <div className="text-slate-500 truncate">
                    Course: {programName} (Sem {student.currentSemester})
                  </div>
                </div>
              </div>
              <div className="bg-blue-950 text-blue-100 px-4 py-1 text-[10px] flex justify-between">
                <span>{branding.email ? `Email: ${branding.email}` : "Official Student ID"}</span>
                <span>Valid Student Identity Card</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Student Receipts (Student Copy Only) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">My Fee Receipts (Student Copy)</CardTitle>
          {student && (
            <a href="/api/fees/ledger">
              <Button size="sm" variant="outline">Download My Fee Ledger PDF</Button>
            </a>
          )}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Receipt No</th>
                <th className="py-2 pr-4">Deposited Amount</th>
                <th className="py-2 pr-4">Mode</th>
                <th className="py-2">Student Copy PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 pr-4 font-mono text-xs">{p.receiptNumber}</td>
                  <td className="py-2 pr-4 font-semibold">{formatPaise(p.amountPaise)}</td>
                  <td className="py-2 pr-4 text-xs">{p.mode}</td>
                  <td className="py-2">
                    <a href={`/api/fees/receipt/${p.id}?copy=student`}>
                      <Button size="sm" variant="outline">Download Student Copy</Button>
                    </a>
                  </td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan={4} className="py-4 text-center text-slate-500">No fee payments recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Student Fee Ledger */}
      <Card>
        <CardHeader><CardTitle className="text-base">My Fee Ledger</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Debit</th>
                <th className="py-2 pr-3">Credit</th>
                <th className="py-2 pr-3">Balance</th>
                <th className="py-2">Narration</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {ledger.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-3 font-mono">{l.entryType}</td>
                  <td className="py-2 pr-3">{formatPaise(l.debitPaise)}</td>
                  <td className="py-2 pr-3 text-emerald-600">{formatPaise(l.creditPaise)}</td>
                  <td className="py-2 pr-3 font-semibold">{formatPaise(l.runningBalancePaise)}</td>
                  <td className="py-2 text-slate-500">{l.narration}</td>
                </tr>
              ))}
              {ledger.length === 0 && (
                <tr><td colSpan={5} className="py-4 text-center text-slate-500">No fee ledger entries yet.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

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
