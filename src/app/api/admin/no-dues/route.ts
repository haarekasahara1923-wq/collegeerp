import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  feeDemands,
  institutes,
  programs,
  studentCertificates,
  students,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { formatPaise } from "@/lib/utils";
import {
  evaluateStudentNoDues,
  generateNoDuesCertificatePdf,
  getPublishedNoDuesStudentIds,
  publishNoDuesToStudentPortal,
} from "@/lib/no-dues";

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("students", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const instituteId = req.nextUrl.searchParams.get("instituteId") || "";
  const programId = req.nextUrl.searchParams.get("programId") || "";

  const [instList, progList, studentList, demandList, certList, publishedIds] =
    await Promise.all([
      db
        .select({ id: institutes.id, name: institutes.name })
        .from(institutes)
        .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
      db
        .select({
          id: programs.id,
          name: programs.name,
          instituteId: programs.instituteId,
          durationSemesters: programs.totalSemesters,
        })
        .from(programs)
        .where(and(eq(programs.tenantId, ctx.tenantId), isNull(programs.deletedAt))),
      db
        .select()
        .from(students)
        .where(and(eq(students.tenantId, ctx.tenantId), isNull(students.deletedAt))),
      db
        .select()
        .from(feeDemands)
        .where(and(eq(feeDemands.tenantId, ctx.tenantId), isNull(feeDemands.deletedAt))),
      db
        .select()
        .from(studentCertificates)
        .where(
          and(
            eq(studentCertificates.tenantId, ctx.tenantId),
            eq(studentCertificates.certificateType, "NO_DUES"),
            isNull(studentCertificates.deletedAt)
          )
        ),
      getPublishedNoDuesStudentIds(ctx.tenantId),
    ]);

  const instMap = new Map(instList.map((i) => [i.id, i.name]));
  const progMap = new Map(progList.map((p) => [p.id, p]));
  const certByStudent = new Map(certList.map((c) => [c.studentId, c]));
  const publishedSet = new Set(publishedIds);

  const filtered = studentList.filter((s) => {
    if (instituteId && s.instituteId !== instituteId) return false;
    if (programId && s.programId !== programId) return false;
    return true;
  });

  const rows = filtered.map((s) => {
    const prog = progMap.get(s.programId);
    const sDemands = demandList.filter((d) => d.studentId === s.id);
    let totalFeePaise = 0;
    let paidFeePaise = 0;
    let remainingFeePaise = 0;
    for (const d of sDemands) {
      const net = Math.max(0, d.totalAmountPaise - d.concessionPaise);
      totalFeePaise += net;
      paidFeePaise += d.paidAmountPaise;
      remainingFeePaise += Math.max(0, net - d.paidAmountPaise);
    }

    const docs = (s.documentsJson ?? {}) as Record<string, unknown>;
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

    const durationSemesters = prog?.durationSemesters ?? 1;
    const cert = certByStudent.get(s.id);

    return {
      studentId: s.id,
      enrollmentNumber: s.enrollmentNumber,
      fullName: s.fullName,
      fatherName: s.fatherName || "—",
      instituteId: s.instituteId,
      instituteName: instMap.get(s.instituteId) ?? "College",
      programId: s.programId,
      programName: prog?.name ?? "Program",
      currentSemester: s.currentSemester,
      durationSemesters,
      degreeCompleted: s.currentSemester >= durationSemesters,
      totalFeePaise,
      paidFeePaise,
      remainingFeePaise,
      tcUploaded,
      migrationUploaded,
      duesList,
      allDuesCleared: duesList.length === 0,
      noDuesCertificateId: cert?.id ?? null,
      noDuesSerialNumber: cert?.serialNumber ?? null,
      publishedToPortal: publishedSet.has(s.id),
    };
  });

  return NextResponse.json({
    institutes: instList,
    programs: progList,
    rows,
  });
}

const postSchema = z.object({
  action: z.enum(["GENERATE", "PUBLISH"]),
  studentId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("students", "edit");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const evaluation = await evaluateStudentNoDues(ctx.tenantId, parsed.data.studentId);
  if (!evaluation) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  if (!evaluation.allDuesCleared) {
    return NextResponse.json(
      {
        error: "Cannot generate No Dues Certificate while dues are pending.",
        duesList: evaluation.duesList,
      },
      { status: 400 }
    );
  }

  let certId = evaluation.noDuesCertificateId;
  let serialNumber = evaluation.noDuesSerialNumber;
  let verifyToken = "";

  if (!certId) {
    serialNumber = `NODUES-${Date.now().toString().slice(-6)}`;
    verifyToken = crypto.randomBytes(16).toString("hex");
    const [inserted] = await db
      .insert(studentCertificates)
      .values({
        tenantId: ctx.tenantId,
        studentId: evaluation.studentId,
        certificateType: "NO_DUES",
        serialNumber,
        verifyToken,
        createdBy: ctx.userId,
      })
      .returning();
    certId = inserted.id;
  }

  if (parsed.data.action === "PUBLISH") {
    await publishNoDuesToStudentPortal(ctx.tenantId, evaluation.studentId);
  }

  if (req.nextUrl.searchParams.get("download") === "1") {
    const pdfBytes = await generateNoDuesCertificatePdf({
      tenantId: ctx.tenantId,
      evaluation,
      serialNumber: serialNumber ?? "NODUES",
      verifyToken: verifyToken || certId,
    });
    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="NO-DUES-${evaluation.enrollmentNumber.replace(/\//g, "-")}.pdf"`,
      },
    });
  }

  return NextResponse.json({
    success: true,
    certificateId: certId,
    serialNumber,
    publishedToPortal: parsed.data.action === "PUBLISH" || evaluation.publishedToPortal,
  });
}
