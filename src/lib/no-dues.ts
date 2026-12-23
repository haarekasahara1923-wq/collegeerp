import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  feeDemands,
  programs,
  studentCertificates,
  students,
  tenantSettings,
} from "@/db/schema";
import { formatPaise } from "@/lib/utils";
import { generateBrandedPdf } from "@/lib/pdf";
import { getCollegeBranding } from "@/lib/pdf-branding";
import { env } from "@/lib/env";

export interface StudentDuesEvaluation {
  studentId: string;
  enrollmentNumber: string;
  fullName: string;
  fatherName: string;
  instituteId: string;
  programId: string;
  programName: string;
  currentSemester: number;
  durationSemesters: number;
  degreeCompleted: boolean;
  totalFeePaise: number;
  paidFeePaise: number;
  remainingFeePaise: number;
  tcUploaded: boolean;
  migrationUploaded: boolean;
  duesList: string[];
  allDuesCleared: boolean;
  noDuesCertificateId: string | null;
  noDuesSerialNumber: string | null;
  publishedToPortal: boolean;
}

export async function getPublishedNoDuesStudentIds(tenantId: string): Promise<string[]> {
  const [row] = await db
    .select({ statutoryConfig: tenantSettings.statutoryConfig })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);
  const cfg = (row?.statutoryConfig ?? {}) as Record<string, unknown>;
  return Array.isArray(cfg.publishedNoDuesStudentIds)
    ? (cfg.publishedNoDuesStudentIds as string[])
    : [];
}

export async function publishNoDuesToStudentPortal(
  tenantId: string,
  studentId: string
): Promise<void> {
  const [row] = await db
    .select({ id: tenantSettings.id, statutoryConfig: tenantSettings.statutoryConfig })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);
  const cfg = ((row?.statutoryConfig ?? {}) as Record<string, unknown>) || {};
  const existing = Array.isArray(cfg.publishedNoDuesStudentIds)
    ? (cfg.publishedNoDuesStudentIds as string[])
    : [];
  const nextSet = new Set(existing);
  nextSet.add(studentId);
  const nextCfg = { ...cfg, publishedNoDuesStudentIds: Array.from(nextSet) };

  if (row) {
    await db
      .update(tenantSettings)
      .set({ statutoryConfig: nextCfg, updatedAt: new Date() })
      .where(eq(tenantSettings.id, row.id));
  } else {
    await db.insert(tenantSettings).values({ tenantId, statutoryConfig: nextCfg });
  }
}

export async function evaluateStudentNoDues(
  tenantId: string,
  studentId: string
): Promise<StudentDuesEvaluation | null> {
  const [student] = await db
    .select()
    .from(students)
    .where(
      and(
        eq(students.id, studentId),
        eq(students.tenantId, tenantId),
        isNull(students.deletedAt)
      )
    )
    .limit(1);

  if (!student) return null;

  const [[prog], demands, certs, publishedIds] = await Promise.all([
    db
      .select()
      .from(programs)
      .where(eq(programs.id, student.programId))
      .limit(1),
    db
      .select()
      .from(feeDemands)
      .where(
        and(
          eq(feeDemands.tenantId, tenantId),
          eq(feeDemands.studentId, student.id),
          isNull(feeDemands.deletedAt)
        )
      ),
    db
      .select()
      .from(studentCertificates)
      .where(
        and(
          eq(studentCertificates.tenantId, tenantId),
          eq(studentCertificates.studentId, student.id),
          eq(studentCertificates.certificateType, "NO_DUES"),
          isNull(studentCertificates.deletedAt)
        )
      )
      .limit(1),
    getPublishedNoDuesStudentIds(tenantId),
  ]);

  let totalFeePaise = 0;
  let paidFeePaise = 0;
  let remainingFeePaise = 0;
  for (const d of demands) {
    const net = Math.max(0, d.totalAmountPaise - d.concessionPaise);
    totalFeePaise += net;
    paidFeePaise += d.paidAmountPaise;
    remainingFeePaise += Math.max(0, net - d.paidAmountPaise);
  }

  const docs = (student.documentsJson ?? {}) as Record<string, unknown>;
  const tcUploaded = Boolean(docs["TC (Transfer Certificate)"]);
  const migrationUploaded = Boolean(docs["Migration Certificate"]);

  const duesList: string[] = [];
  if (remainingFeePaise > 0) {
    duesList.push(`Fee Balance Due: ${formatPaise(remainingFeePaise)}`);
  }
  if (!tcUploaded) {
    duesList.push("TC (Transfer Certificate) Due");
  }
  if (!migrationUploaded) {
    duesList.push("Migration Certificate Due");
  }

  const durationSemesters = prog?.totalSemesters ?? 1;
  const cert = certs[0] ?? null;

  return {
    studentId: student.id,
    enrollmentNumber: student.enrollmentNumber,
    fullName: student.fullName,
    fatherName: student.fatherName || "—",
    instituteId: student.instituteId,
    programId: student.programId,
    programName: prog?.name ?? "Program",
    currentSemester: student.currentSemester,
    durationSemesters,
    degreeCompleted: student.currentSemester >= durationSemesters,
    totalFeePaise,
    paidFeePaise,
    remainingFeePaise,
    tcUploaded,
    migrationUploaded,
    duesList,
    allDuesCleared: duesList.length === 0,
    noDuesCertificateId: cert?.id ?? null,
    noDuesSerialNumber: cert?.serialNumber ?? null,
    publishedToPortal: publishedIds.includes(student.id),
  };
}

export async function generateNoDuesCertificatePdf(params: {
  tenantId: string;
  evaluation: StudentDuesEvaluation;
  serialNumber: string;
  verifyToken: string;
}): Promise<Uint8Array> {
  const branding = await getCollegeBranding(
    params.tenantId,
    params.evaluation.instituteId
  );

  return generateBrandedPdf({
    institutionName: branding.name,
    branding,
    title: "NO DUES & CLEARANCE CERTIFICATE",
    subtitle: `Certificate No: ${params.serialNumber} • Issued: ${new Date().toLocaleDateString("en-IN")}`,
    lines: [
      { label: "Student Name", value: params.evaluation.fullName },
      { label: "Father's Name", value: params.evaluation.fatherName },
      { label: "Enrollment No.", value: params.evaluation.enrollmentNumber },
      {
        label: "Course / Program",
        value: `${params.evaluation.programName} (Sem ${params.evaluation.currentSemester} / ${params.evaluation.durationSemesters})`,
      },
      { label: "Total Fee Deposited", value: formatPaise(params.evaluation.paidFeePaise) },
      { label: "Pending Fee Balance", value: "NIL (Rs. 0.00)" },
      { label: "TC & Migration Status", value: "Verified & Submitted" },
      {
        label: "Clearance Declaration",
        value: "All college, library, fee, and document dues are cleared.",
      },
    ],
    qrVerifyUrl: `${env.NEXT_PUBLIC_APP_URL}/verify/${params.verifyToken}`,
    footerNote: "Official No Dues Certificate issued by College Administration.",
  });
}
