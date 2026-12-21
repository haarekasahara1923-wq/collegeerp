import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { db } from "@/db";
import { applications, institutes, programs, tenants } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { formatPaise } from "@/lib/utils";

function decodeDataUrl(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mime: match[1].toLowerCase(), buffer: Buffer.from(match[2], "base64") };
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  let ctx;
  try {
    ctx = await requirePermission("admissions", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const format = (req.nextUrl.searchParams.get("format") || "pdf").toLowerCase();

  const [app] = await db
    .select()
    .from(applications)
    .where(and(eq(applications.id, params.id), eq(applications.tenantId, ctx.tenantId)))
    .limit(1);

  if (!app) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const [inst] = await db
    .select({ name: institutes.name })
    .from(institutes)
    .where(eq(institutes.id, app.instituteId))
    .limit(1);

  const [prog] = await db
    .select({ name: programs.name })
    .from(programs)
    .where(eq(programs.id, app.programId))
    .limit(1);

  const fields: Array<[string, string]> = [
    ["Application Number", app.applicationNumber],
    ["Enrollment Number", app.enrollmentNumber || "Pending"],
    ["Date of Admission", app.admissionDate || "—"],
    ["Academic Session", app.academicSession || "—"],
    ["Applicant Name", app.fullName],
    ["Father's Name", app.fatherName || "—"],
    ["Mother's Name", app.motherName || "—"],
    ["Date of Birth", app.dob || "—"],
    ["Address", app.address || "—"],
    ["Mobile No.", app.phone],
    ["WhatsApp No.", app.whatsappNo || "—"],
    ["Email ID", app.email || "—"],
    ["Percent (Merit Score)", `${(app.meritScore / 100).toFixed(2)}%`],
    ["Caste / Category", app.category],
    ["Aadhaar No.", app.aadhaarNumber || "—"],
    ["PAN No.", app.panNumber || "—"],
    ["Samagra ID No.", app.samagraId || "—"],
    ["APAAR / ABC ID", app.aparId || "—"],
    ["Bank Name", app.bankName || "—"],
    ["Bank Account No.", app.bankAccountNo || "—"],
    ["IFSC Code", app.ifscCode || "—"],
    ["Course / Program", prog?.name || "—"],
    ["Semester / Year", `Semester ${app.semesterNumber}`],
    ["Standard Fee", formatPaise(app.standardFeePaise)],
    ["Waiver", formatPaise(app.waiverPaise)],
    ["Scholarship (Caste-wise)", formatPaise(app.scholarshipPaise)],
    ["Previous Dues", formatPaise(app.previousDuesPaise)],
    ["Net Payable Fee", formatPaise(app.netFeePaise)],
  ];

  const docs = (app.documentsJson ?? {}) as Record<
    string,
    { name: string; mimeType: string; dataUrl: string }
  >;

  if (format === "docx") {
    const tableRows = fields.map(
      ([label, value]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 35, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ children: [new TextRun({ text: label, bold: true })] })],
            }),
            new TableCell({
              width: { size: 65, type: WidthType.PERCENTAGE },
              children: [new Paragraph(value)],
            }),
          ],
        })
    );

    const docChildren: Array<Paragraph | Table> = [
      new Paragraph({
        children: [
          new TextRun({
            text: `${inst?.name ?? ""} (${tenant?.name ?? "CollegeOS"})`,
            bold: true,
            size: 28,
          }),
        ],
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `ADMISSION APPLICATION FORM — ${app.applicationNumber}`,
            bold: true,
            size: 22,
          }),
        ],
      }),
      new Paragraph({ text: "" }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tableRows,
      }),
      new Paragraph({ text: "" }),
      new Paragraph({
        children: [new TextRun({ text: "Attached Documents:", bold: true, size: 22 })],
      }),
    ];

    for (const [docKey, docVal] of Object.entries(docs)) {
      docChildren.push(
        new Paragraph({
          children: [
            new TextRun({ text: `• ${docKey}: ${docVal.name} (${docVal.mimeType})`, bold: true }),
          ],
        })
      );
      const decoded = decodeDataUrl(docVal.dataUrl);
      if (decoded && (decoded.mime.includes("jpeg") || decoded.mime.includes("jpg") || decoded.mime.includes("png"))) {
        docChildren.push(
          new Paragraph({
            children: [
              new ImageRun({
                data: decoded.buffer,
                transformation: { width: 320, height: 220 },
                type: decoded.mime.includes("png") ? "png" : "jpg",
              }),
            ],
          })
        );
      }
    }

    const doc = new Document({
      sections: [{ children: docChildren }],
    });
    const buffer = await Packer.toBuffer(doc);

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="application-${app.applicationNumber.replace(
          /\//g,
          "-"
        )}.docx"`,
      },
    });
  }

  // PDF format with embedded/appended attachments
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let page = pdfDoc.addPage([595.28, 841.89]);
  let y = 795;

  page.drawText(`${inst?.name ?? ""} (${tenant?.name ?? "CollegeOS"})`, {
    x: 45,
    y,
    size: 14,
    font: fontBold,
    color: rgb(0.11, 0.25, 0.56),
  });
  y -= 20;
  page.drawText(`ADMISSION APPLICATION FORM — ${app.applicationNumber}`, {
    x: 45,
    y,
    size: 11,
    font: fontBold,
  });
  y -= 25;

  for (const [label, value] of fields) {
    if (y < 60) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = 795;
    }
    page.drawText(`${label}:`, { x: 45, y, size: 9.5, font: fontBold });
    page.drawText(value.slice(0, 72), { x: 205, y, size: 9.5, font: fontRegular });
    y -= 19;
  }

  // Append uploaded documents (images as pages, PDFs merged as pages)
  for (const [docKey, docVal] of Object.entries(docs)) {
    const decoded = decodeDataUrl(docVal.dataUrl);
    if (!decoded) continue;

    try {
      if (decoded.mime.includes("pdf")) {
        const attachedPdf = await PDFDocument.load(decoded.buffer);
        const copiedPages = await pdfDoc.copyPages(attachedPdf, attachedPdf.getPageIndices());
        for (const cp of copiedPages) {
          pdfDoc.addPage(cp);
        }
      } else if (decoded.mime.includes("jpeg") || decoded.mime.includes("jpg")) {
        const img = await pdfDoc.embedJpg(decoded.buffer);
        const p = pdfDoc.addPage([595.28, 841.89]);
        p.drawText(`Attachment: ${docKey} (${docVal.name})`, {
          x: 45,
          y: 800,
          size: 11,
          font: fontBold,
        });
        const scaled = img.scaleToFit(500, 700);
        p.drawImage(img, {
          x: 45,
          y: 780 - scaled.height,
          width: scaled.width,
          height: scaled.height,
        });
      } else if (decoded.mime.includes("png")) {
        const img = await pdfDoc.embedPng(decoded.buffer);
        const p = pdfDoc.addPage([595.28, 841.89]);
        p.drawText(`Attachment: ${docKey} (${docVal.name})`, {
          x: 45,
          y: 800,
          size: 11,
          font: fontBold,
        });
        const scaled = img.scaleToFit(500, 700);
        p.drawImage(img, {
          x: 45,
          y: 780 - scaled.height,
          width: scaled.width,
          height: scaled.height,
        });
      }
    } catch {
      // Skip malformed attachment without failing entire form export
    }
  }

  const bytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="application-${app.applicationNumber.replace(
        /\//g,
        "-"
      )}.pdf"`,
    },
  });
}
