import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { CollegeBranding, embedDataUrlImage } from "@/lib/pdf-branding";

export interface StudentIdCardInput {
  branding: CollegeBranding;
  studentName: string;
  fatherName: string;
  enrollmentNumber: string;
  programName: string;
  academicSession: string;
  photoDataUrl?: string | null;
}

// Standard ISO/IEC 7810 ID-1 (CR80) size: 85.60 mm × 53.98 mm = 242.65 pt × 153.00 pt
const CR80_WIDTH = 242.65;
const CR80_HEIGHT = 153.0;

export async function generateStudentIdCardPdf(
  input: StudentIdCardInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([CR80_WIDTH, CR80_HEIGHT]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Subtle card background
  page.drawRectangle({
    x: 0,
    y: 0,
    width: CR80_WIDTH,
    height: CR80_HEIGHT,
    color: rgb(0.985, 0.99, 1),
  });

  // Top Royal Navy Header Banner
  const headerH = 38;
  page.drawRectangle({
    x: 0,
    y: CR80_HEIGHT - headerH,
    width: CR80_WIDTH,
    height: headerH,
    color: rgb(0.08, 0.2, 0.46),
  });

  // Gold accent line under header
  page.drawRectangle({
    x: 0,
    y: CR80_HEIGHT - headerH - 2,
    width: CR80_WIDTH,
    height: 2,
    color: rgb(0.85, 0.65, 0.18),
  });

  const logoImg = await embedDataUrlImage(pdfDoc, input.branding.logoUrl);
  let headerTextX = 10;
  if (logoImg) {
    page.drawRectangle({
      x: 8,
      y: CR80_HEIGHT - headerH + 5,
      width: 28,
      height: 28,
      color: rgb(1, 1, 1),
    });
    page.drawImage(logoImg, {
      x: 9.5,
      y: CR80_HEIGHT - headerH + 6.5,
      width: 25,
      height: 25,
    });
    headerTextX = 41;
  }

  page.drawText(input.branding.name.slice(0, 38), {
    x: headerTextX,
    y: CR80_HEIGHT - 14,
    size: 8.2,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  if (input.branding.addressLine) {
    page.drawText(input.branding.addressLine.slice(0, 52), {
      x: headerTextX,
      y: CR80_HEIGHT - 23.5,
      size: 5.5,
      font: fontRegular,
      color: rgb(0.85, 0.9, 0.98),
    });
  }

  const subMeta = [
    input.branding.regNo ? `Reg: ${input.branding.regNo}` : "",
    input.branding.phone ? `Ph: ${input.branding.phone}` : "",
  ]
    .filter(Boolean)
    .join("  •  ");
  if (subMeta) {
    page.drawText(subMeta.slice(0, 55), {
      x: headerTextX,
      y: CR80_HEIGHT - 32,
      size: 5.3,
      font: fontRegular,
      color: rgb(0.95, 0.85, 0.55),
    });
  }

  // Student Photo Box (Left)
  const photoX = 10;
  const photoY = 26;
  const photoW = 54;
  const photoH = 68;
  page.drawRectangle({
    x: photoX,
    y: photoY,
    width: photoW,
    height: photoH,
    color: rgb(0.95, 0.96, 0.98),
    borderColor: rgb(0.15, 0.3, 0.6),
    borderWidth: 1,
  });

  const photoImg = await embedDataUrlImage(pdfDoc, input.photoDataUrl);
  if (photoImg) {
    page.drawImage(photoImg, {
      x: photoX + 1.5,
      y: photoY + 1.5,
      width: photoW - 3,
      height: photoH - 3,
    });
  } else {
    page.drawText("STUDENT", {
      x: photoX + 13,
      y: photoY + 36,
      size: 6,
      font: fontBold,
      color: rgb(0.55, 0.6, 0.68),
    });
    page.drawText("PHOTO", {
      x: photoX + 16,
      y: photoY + 27,
      size: 6,
      font: fontBold,
      color: rgb(0.55, 0.6, 0.68),
    });
  }

  // Right Side: Student Details
  const infoX = 72;
  page.drawRectangle({
    x: infoX,
    y: 96,
    width: 78,
    height: 11,
    color: rgb(0.9, 0.94, 1),
  });
  page.drawText("STUDENT ID CARD", {
    x: infoX + 5,
    y: 99,
    size: 6.2,
    font: fontBold,
    color: rgb(0.08, 0.22, 0.5),
  });

  if (input.academicSession) {
    page.drawText(input.academicSession.slice(0, 14), {
      x: infoX + 84,
      y: 99,
      size: 6,
      font: fontBold,
      color: rgb(0.4, 0.45, 0.52),
    });
  }

  // Name
  page.drawText(input.studentName.slice(0, 28), {
    x: infoX,
    y: 83,
    size: 9,
    font: fontBold,
    color: rgb(0.08, 0.1, 0.15),
  });

  // Father's Name
  page.drawText("Father's Name:", {
    x: infoX,
    y: 71,
    size: 5.8,
    font: fontBold,
    color: rgb(0.42, 0.46, 0.55),
  });
  page.drawText((input.fatherName || "—").slice(0, 28), {
    x: infoX,
    y: 63,
    size: 6.8,
    font: fontRegular,
    color: rgb(0.15, 0.18, 0.24),
  });

  // Enrollment No.
  page.drawText("Enrollment No.:", {
    x: infoX,
    y: 51,
    size: 5.8,
    font: fontBold,
    color: rgb(0.42, 0.46, 0.55),
  });
  page.drawText(input.enrollmentNumber.slice(0, 26), {
    x: infoX,
    y: 42.5,
    size: 7.4,
    font: fontBold,
    color: rgb(0.08, 0.22, 0.52),
  });

  // Program / Course
  page.drawText(`Course: ${input.programName}`.slice(0, 34), {
    x: infoX,
    y: 30,
    size: 6.3,
    font: fontRegular,
    color: rgb(0.22, 0.25, 0.32),
  });

  // Bottom Navy Strip
  page.drawRectangle({
    x: 0,
    y: 0,
    width: CR80_WIDTH,
    height: 15,
    color: rgb(0.08, 0.2, 0.46),
  });

  const footerText = input.branding.email
    ? `Email: ${input.branding.email}  |  Official Student Identity Card`
    : "Official Student Identity Card";
  page.drawText(footerText.slice(0, 62), {
    x: 10,
    y: 5,
    size: 5.5,
    font: fontRegular,
    color: rgb(0.92, 0.95, 1),
  });

  return pdfDoc.save();
}
