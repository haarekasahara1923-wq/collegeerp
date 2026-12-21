import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { CollegeBranding, drawPremiumPdfHeader } from "@/lib/pdf-branding";

export interface SimpleDocumentPdfInput {
  title: string;
  subtitle?: string;
  institutionName: string;
  branding?: CollegeBranding;
  lines: Array<{ label: string; value: string }>;
  qrVerifyUrl?: string;
  footerNote?: string;
}

export async function generateBrandedPdf(
  input: SimpleDocumentPdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const { height, width } = page.getSize();
  let y = height - 56;

  if (input.branding) {
    y = await drawPremiumPdfHeader(
      pdfDoc,
      page,
      input.branding,
      input.title,
      input.subtitle
    );
    y -= 10;
  } else {
    page.drawRectangle({
      x: 40,
      y: height - 95,
      width: width - 80,
      height: 60,
      color: rgb(0.95, 0.97, 1),
    });

    page.drawText(input.institutionName, {
      x: 52,
      y: y,
      size: 16,
      font: fontBold,
      color: rgb(0.11, 0.25, 0.56),
    });
    y -= 20;

    page.drawText(input.title, {
      x: 52,
      y,
      size: 12,
      font: fontBold,
      color: rgb(0.15, 0.15, 0.2),
    });

    if (input.subtitle) {
      y -= 16;
      page.drawText(input.subtitle, {
        x: 52,
        y,
        size: 9.5,
        font: fontRegular,
        color: rgb(0.4, 0.45, 0.5),
      });
    }

    y -= 36;
  }
  for (const line of input.lines) {
    if (y < 110) break;
    page.drawText(`${line.label}:`, {
      x: 52,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.25, 0.28, 0.35),
    });
    page.drawText(line.value, {
      x: 200,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.1, 0.1, 0.12),
    });
    y -= 22;
  }

  if (input.qrVerifyUrl) {
    const qrDataUrl = await QRCode.toDataURL(input.qrVerifyUrl, {
      width: 140,
      margin: 1,
    });
    const qrBase64 = qrDataUrl.split(",")[1];
    const qrImage = await pdfDoc.embedPng(Buffer.from(qrBase64, "base64"));
    page.drawImage(qrImage, {
      x: width - 140,
      y: 65,
      width: 85,
      height: 85,
    });
    page.drawText("Scan to verify", {
      x: width - 132,
      y: 52,
      size: 8,
      font: fontRegular,
      color: rgb(0.4, 0.45, 0.5),
    });
  }

  if (input.footerNote) {
    page.drawText(input.footerNote, {
      x: 52,
      y: 48,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.45, 0.5, 0.55),
    });
  }

  return pdfDoc.save();
}
