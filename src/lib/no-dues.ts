import { and, eq, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { db } from "@/db";
import {
  feeDemands,
  programs,
  studentCertificates,
  students,
  tenantSettings,
} from "@/db/schema";
import { formatPaise } from "@/lib/utils";
import { drawPremiumPdfHeader, getCollegeBranding } from "@/lib/pdf-branding";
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

  const currentDateIst = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  // Formal outer Royal Navy border & inner Gold border
  page.drawRectangle({
    x: 18,
    y: 18,
    width: width - 36,
    height: height - 36,
    borderColor: rgb(0.08, 0.2, 0.46),
    borderWidth: 2,
  });
  page.drawRectangle({
    x: 23,
    y: 23,
    width: width - 46,
    height: height - 46,
    borderColor: rgb(0.84, 0.64, 0.16),
    borderWidth: 1,
  });

  // Premium College Branding Header
  let y = await drawPremiumPdfHeader(pdfDoc, page, branding);
  y -= 8;

  // Certificate No. (left) & Current Date (right)
  page.drawText(`Certificate No.: ${params.serialNumber}`, {
    x: 42,
    y,
    size: 9.5,
    font: fontBold,
    color: rgb(0.2, 0.24, 0.32),
  });
  page.drawText(`Date: ${currentDateIst}`, {
    x: width - 145,
    y,
    size: 9.5,
    font: fontBold,
    color: rgb(0.08, 0.2, 0.46),
  });
  y -= 32;

  // Centered Certificate Title Banner
  const titleText = "NO DUES CERTIFICATE";
  const titleW = fontBold.widthOfTextAtSize(titleText, 18);
  page.drawRectangle({
    x: (width - (titleW + 44)) / 2,
    y: y - 8,
    width: titleW + 44,
    height: 30,
    color: rgb(0.95, 0.97, 1),
    borderColor: rgb(0.08, 0.2, 0.46),
    borderWidth: 1,
  });
  page.drawText(titleText, {
    x: (width - titleW) / 2,
    y,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.2, 0.46),
  });
  y -= 42;

  // Formal Certification Paragraph
  const bodyLines = [
    `This is to certify that ${params.evaluation.fullName},`,
    `Son/Daughter of ${params.evaluation.fatherName}, bearing Enrollment No. ${params.evaluation.enrollmentNumber},`,
    `a bonafide student of ${params.evaluation.programName} (Semester ${params.evaluation.currentSemester} / ${params.evaluation.durationSemesters}),`,
    `has successfully cleared all Tuition/Academic Fees, Library, Laboratory,`,
    `and Required Document (Transfer Certificate & Migration Certificate) dues`,
    `towards ${branding.name} as on ${currentDateIst}.`,
  ];

  for (const line of bodyLines) {
    page.drawText(line, {
      x: 46,
      y,
      size: 10.8,
      font: fontRegular,
      color: rgb(0.14, 0.16, 0.22),
    });
    y -= 20;
  }

  y -= 14;

  // Structured Clearance Summary Table
  const tableX = 46;
  const tableW = width - 92;
  const rows: Array<[string, string]> = [
    ["Student Name", params.evaluation.fullName],
    ["Father's Name", params.evaluation.fatherName],
    ["Enrollment Number", params.evaluation.enrollmentNumber],
    [
      "Course / Program",
      `${params.evaluation.programName} (Sem ${params.evaluation.currentSemester} / ${params.evaluation.durationSemesters})`,
    ],
    ["Total Fee Deposited", formatPaise(params.evaluation.paidFeePaise)],
    ["Pending Fee Balance", "NIL (Rs. 0.00)"],
    ["TC & Migration Certificate", "Verified & Submitted"],
    ["Clearance & Issue Date", `CLEARED — Issued on ${currentDateIst}`],
  ];

  page.drawRectangle({
    x: tableX,
    y: y - 16,
    width: tableW,
    height: 24,
    color: rgb(0.08, 0.2, 0.46),
  });
  page.drawText("CLEARANCE PARTICULARS", {
    x: tableX + 12,
    y: y - 8,
    size: 9.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  y -= 16;

  for (const [label, value] of rows) {
    y -= 24;
    page.drawRectangle({
      x: tableX,
      y,
      width: tableW,
      height: 24,
      borderColor: rgb(0.84, 0.87, 0.92),
      borderWidth: 0.6,
      color: rgb(0.99, 0.995, 1),
    });
    page.drawText(label, {
      x: tableX + 12,
      y: y + 7,
      size: 9.5,
      font: fontBold,
      color: rgb(0.25, 0.28, 0.35),
    });
    page.drawText(value.slice(0, 56), {
      x: tableX + 190,
      y: y + 7,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.1, 0.12, 0.16),
    });
  }

  // QR Code & Signature Area
  const qrVerifyUrl = `${env.NEXT_PUBLIC_APP_URL}/verify/${params.verifyToken}`;
  const qrDataUrl = await QRCode.toDataURL(qrVerifyUrl, { width: 130, margin: 1 });
  const qrImg = await pdfDoc.embedPng(Buffer.from(qrDataUrl.split(",")[1], "base64"));

  page.drawImage(qrImg, {
    x: 46,
    y: 58,
    width: 72,
    height: 72,
  });
  page.drawText("Scan to verify", {
    x: 54,
    y: 46,
    size: 8,
    font: fontRegular,
    color: rgb(0.4, 0.45, 0.52),
  });

  // Accounts / Registrar Signature
  page.drawLine({
    start: { x: 205, y: 76 },
    end: { x: 335, y: 76 },
    thickness: 0.8,
    color: rgb(0.3, 0.35, 0.42),
  });
  page.drawText("Accounts / Registrar", {
    x: 225,
    y: 62,
    size: 9,
    font: fontBold,
    color: rgb(0.2, 0.24, 0.32),
  });

  // Principal / Head of Institution Signature
  page.drawLine({
    start: { x: 395, y: 76 },
    end: { x: 545, y: 76 },
    thickness: 0.8,
    color: rgb(0.3, 0.35, 0.42),
  });
  page.drawText("Principal / Authorised Signatory", {
    x: 400,
    y: 62,
    size: 9,
    font: fontBold,
    color: rgb(0.2, 0.24, 0.32),
  });

  page.drawText(
    `Generated on ${currentDateIst} • Official No Dues Certificate — ${branding.name}`.slice(0, 88),
    {
      x: 46,
      y: 31,
      size: 7.5,
      font: fontItalic,
      color: rgb(0.45, 0.5, 0.58),
    }
  );

  return pdfDoc.save();
}
