import { and, eq, isNull } from "drizzle-orm";
import { PDFDocument, PDFImage, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import { institutes, tenants } from "@/db/schema";

export interface CollegeBranding {
  name: string;
  addressLine: string;
  email: string;
  phone: string;
  regNo: string;
  website: string;
  logoUrl: string | null;
}

export async function getCollegeBranding(
  tenantId: string,
  instituteId?: string | null
): Promise<CollegeBranding> {
  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);

  let inst = null;
  if (instituteId) {
    const [found] = await db
      .select()
      .from(institutes)
      .where(and(eq(institutes.id, instituteId), eq(institutes.tenantId, tenantId)))
      .limit(1);
    inst = found ?? null;
  }

  if (!inst) {
    const [firstInst] = await db
      .select()
      .from(institutes)
      .where(and(eq(institutes.tenantId, tenantId), isNull(institutes.deletedAt)))
      .limit(1);
    inst = firstInst ?? null;
  }

  const addressParts = [inst?.address, inst?.city, inst?.state, inst?.pincode].filter(Boolean);

  return {
    name: inst?.name || tenant?.name || "CollegeOS Institution",
    addressLine: addressParts.join(", "),
    email: inst?.email || "",
    phone: inst?.phone || "",
    regNo: inst?.affiliationNumber || "",
    website: inst?.website || "",
    logoUrl: inst?.logoUrl || null,
  };
}

export async function embedDataUrlImage(
  pdfDoc: PDFDocument,
  dataUrl?: string | null
): Promise<PDFImage | null> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  try {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx).toLowerCase();
    const base64 = dataUrl.slice(commaIdx + 1);
    const bytes = Buffer.from(base64, "base64");
    if (header.includes("image/png")) {
      return await pdfDoc.embedPng(bytes);
    }
    if (header.includes("image/jpeg") || header.includes("image/jpg")) {
      return await pdfDoc.embedJpg(bytes);
    }
    return null;
  } catch {
    return null;
  }
}

export async function drawPremiumPdfHeader(
  pdfDoc: PDFDocument,
  page: PDFPage,
  branding: CollegeBranding,
  docTitle?: string,
  docSubtitle?: string
): Promise<number> {
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const { width, height } = page.getSize();

  const topY = height - 28;
  const boxHeight = 66;
  const boxY = topY - boxHeight;

  // Soft tinted header card + top royal-navy accent strip
  page.drawRectangle({
    x: 34,
    y: boxY,
    width: width - 68,
    height: boxHeight,
    color: rgb(0.955, 0.97, 0.995),
    borderColor: rgb(0.84, 0.88, 0.95),
    borderWidth: 0.75,
  });

  page.drawRectangle({
    x: 34,
    y: topY - 4,
    width: width - 68,
    height: 4,
    color: rgb(0.09, 0.22, 0.5),
  });

  const logoImg = await embedDataUrlImage(pdfDoc, branding.logoUrl);
  let textX = 46;
  if (logoImg) {
    page.drawRectangle({
      x: 44,
      y: boxY + 9,
      width: 46,
      height: 46,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.85, 0.89, 0.95),
      borderWidth: 0.5,
    });
    page.drawImage(logoImg, {
      x: 47,
      y: boxY + 12,
      width: 40,
      height: 40,
    });
    textX = 100;
  }

  // College Name
  page.drawText(branding.name.slice(0, 62), {
    x: textX,
    y: topY - 21,
    size: 13.5,
    font: fontBold,
    color: rgb(0.08, 0.2, 0.48),
  });

  let infoY = topY - 34;
  if (branding.regNo) {
    page.drawText(`Reg. / Affiliation No.: ${branding.regNo}`.slice(0, 75), {
      x: textX,
      y: infoY,
      size: 7.5,
      font: fontBold,
      color: rgb(0.62, 0.4, 0.05),
    });
    infoY -= 11;
  }

  if (branding.addressLine) {
    page.drawText(branding.addressLine.slice(0, 82), {
      x: textX,
      y: infoY,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.28, 0.32, 0.4),
    });
    infoY -= 10.5;
  }

  const contactParts = [
    branding.email ? `Email: ${branding.email}` : "",
    branding.phone ? `Contact: ${branding.phone}` : "",
    branding.website ? branding.website : "",
  ].filter(Boolean);

  if (contactParts.length > 0) {
    page.drawText(contactParts.join("  |  ").slice(0, 86), {
      x: textX,
      y: infoY,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.32, 0.37, 0.45),
    });
  }

  let nextY = boxY - 16;
  if (docTitle) {
    page.drawText(docTitle, {
      x: 36,
      y: nextY,
      size: 11,
      font: fontBold,
      color: rgb(0.1, 0.12, 0.18),
    });
    nextY -= 13;
  }
  if (docSubtitle) {
    page.drawText(docSubtitle, {
      x: 36,
      y: nextY,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.4, 0.45, 0.52),
    });
    nextY -= 12;
  }

  // Crisp gold/slate divider
  page.drawLine({
    start: { x: 34, y: nextY },
    end: { x: width - 34, y: nextY },
    thickness: 0.75,
    color: rgb(0.82, 0.85, 0.9),
  });

  return nextY - 14;
}
