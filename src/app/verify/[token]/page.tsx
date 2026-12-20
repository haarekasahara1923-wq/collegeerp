import { eq } from "drizzle-orm";
import { CheckCircle2, XCircle } from "lucide-react";
import { db } from "@/db";
import { results, studentCertificates, students, tenants } from "@/db/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function VerifyTokenPage({
  params,
}: {
  params: { token: string };
}) {
  const [cert] = await db
    .select()
    .from(studentCertificates)
    .where(eq(studentCertificates.verifyToken, params.token))
    .limit(1);

  const [result] = !cert
    ? await db
        .select()
        .from(results)
        .where(eq(results.verifyToken, params.token))
        .limit(1)
    : [null];

  const record = cert || result;
  let studentName = "";
  let enrollmentNo = "";
  let orgName = "";

  if (record) {
    const [st] = await db
      .select({ fullName: students.fullName, enrollmentNumber: students.enrollmentNumber })
      .from(students)
      .where(eq(students.id, record.studentId))
      .limit(1);
    const [t] = await db
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, record.tenantId))
      .limit(1);
    studentName = st?.fullName ?? "";
    enrollmentNo = st?.enrollmentNumber ?? "";
    orgName = t?.name ?? "";
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {record ? (
              <>
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <span>Document Verified</span>
              </>
            ) : (
              <>
                <XCircle className="h-6 w-6 text-red-600" />
                <span>Verification Failed</span>
              </>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {cert && (
            <>
              <div><strong>Institution:</strong> {orgName}</div>
              <div><strong>Document Type:</strong> {cert.certificateType}</div>
              <div><strong>Serial No:</strong> {cert.serialNumber}</div>
              <div><strong>Student:</strong> {studentName} ({enrollmentNo})</div>
            </>
          )}
          {result && (
            <>
              <div><strong>Institution:</strong> {orgName}</div>
              <div><strong>Document Type:</strong> Semester {result.semesterNumber} Marksheet</div>
              <div><strong>Student:</strong> {studentName} ({enrollmentNo})</div>
              <div><strong>SGPA:</strong> {(result.sgpaX100 / 100).toFixed(2)}</div>
              <div><strong>CGPA:</strong> {(result.cgpaX100 / 100).toFixed(2)}</div>
              <div><strong>Status:</strong> {result.resultStatus}</div>
            </>
          )}
          {!record && (
            <p className="text-slate-500">
              No valid certificate or marksheet found for token <code>{params.token}</code>.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
