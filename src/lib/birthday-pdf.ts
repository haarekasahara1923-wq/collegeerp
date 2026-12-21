import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { CollegeBranding, embedDataUrlImage } from "@/lib/pdf-branding";

export function getTodayIstDateString(): string {
  // Returns YYYY-MM-DD in Asia/Kolkata timezone
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isBirthdayToday(dobStr?: string | null): {
  isToday: boolean;
  todayStr: string;
} {
  const todayStr = getTodayIstDateString();
  if (!dobStr) return { isToday: false, todayStr };

  const clean = dobStr.trim();
  const [, todayMonth, todayDay] = todayStr.split("-");

  let dobMonth = "";
  let dobDay = "";

  // Match YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(clean);
  if (isoMatch) {
    dobMonth = isoMatch[2].padStart(2, "0");
    dobDay = isoMatch[3].padStart(2, "0");
  } else {
    // Match DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(clean);
    if (dmyMatch) {
      dobDay = dmyMatch[1].padStart(2, "0");
      dobMonth = dmyMatch[2].padStart(2, "0");
    }
  }

  return {
    isToday: Boolean(dobMonth && dobDay && dobMonth === todayMonth && dobDay === todayDay),
    todayStr,
  };
}

export interface BirthdayWishPdfInput {
  branding: CollegeBranding;
  recipientName: string;
  roleLabel: string; // e.g., "Dear Student" or "Dear Faculty / Staff Member"
  subDetail: string; // e.g., "B.Tech CSE • Enroll: ..." or "Assistant Professor • EMP-..."
  todayStr: string;
  photoDataUrl?: string | null;
}

export async function generateBirthdayWishPdf(
  input: BirthdayWishPdfInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  // Elegant A5 Landscape greeting card: 595.28 × 420.94 pt
  const page = pdfDoc.addPage([595.28, 420.94]);
  const { width, height } = page.getSize();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  // Warm cream background
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.995, 0.985, 0.96),
  });

  // Outer Royal Navy border + Inner Gold border
  page.drawRectangle({
    x: 16,
    y: 16,
    width: width - 32,
    height: height - 32,
    borderColor: rgb(0.08, 0.2, 0.46),
    borderWidth: 2.5,
  });
  page.drawRectangle({
    x: 22,
    y: 22,
    width: width - 44,
    height: height - 44,
    borderColor: rgb(0.84, 0.64, 0.16),
    borderWidth: 1.2,
  });

  // Top College Branding Header Banner
  const headerH = 70;
  page.drawRectangle({
    x: 23,
    y: height - 23 - headerH,
    width: width - 46,
    height: headerH,
    color: rgb(0.08, 0.2, 0.46),
  });

  const logoImg = await embedDataUrlImage(pdfDoc, input.branding.logoUrl);
  let headerTextX = 38;
  if (logoImg) {
    page.drawRectangle({
      x: 36,
      y: height - 23 - headerH + 11,
      width: 48,
      height: 48,
      color: rgb(1, 1, 1),
    });
    page.drawImage(logoImg, {
      x: 39,
      y: height - 23 - headerH + 14,
      width: 42,
      height: 42,
    });
    headerTextX = 96;
  }

  page.drawText(input.branding.name.slice(0, 56), {
    x: headerTextX,
    y: height - 48,
    size: 14,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  if (input.branding.addressLine) {
    page.drawText(input.branding.addressLine.slice(0, 78), {
      x: headerTextX,
      y: height - 63,
      size: 8,
      font: fontRegular,
      color: rgb(0.85, 0.9, 0.98),
    });
  }

  const metaLine = [
    input.branding.regNo ? `Reg. No.: ${input.branding.regNo}` : "",
    input.branding.phone ? `Contact: ${input.branding.phone}` : "",
    input.branding.email ? `Email: ${input.branding.email}` : "",
  ]
    .filter(Boolean)
    .join("  |  ");

  if (metaLine) {
    page.drawText(metaLine.slice(0, 86), {
      x: headerTextX,
      y: height - 77,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.96, 0.84, 0.5),
    });
  }

  // Optional Recipient Photo on right
  const photoImg = await embedDataUrlImage(pdfDoc, input.photoDataUrl);
  const contentWidth = photoImg ? width - 165 : width - 80;
  if (photoImg) {
    page.drawRectangle({
      x: width - 118,
      y: 145,
      width: 76,
      height: 94,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.84, 0.64, 0.16),
      borderWidth: 1.5,
    });
    page.drawImage(photoImg, {
      x: width - 115,
      y: 148,
      width: 70,
      height: 88,
    });
  }

  // Gold Ribbon Tag
  page.drawRectangle({
    x: 40,
    y: 274,
    width: 195,
    height: 20,
    color: rgb(0.96, 0.9, 0.72),
    borderColor: rgb(0.84, 0.64, 0.16),
    borderWidth: 0.75,
  });
  page.drawText("WARM BIRTHDAY GREETINGS", {
    x: 52,
    y: 280,
    size: 9.5,
    font: fontBold,
    color: rgb(0.55, 0.36, 0.04),
  });

  // Main Heading
  page.drawText("Happy Birthday!", {
    x: 40,
    y: 238,
    size: 26,
    font: fontBold,
    color: rgb(0.08, 0.2, 0.46),
  });

  page.drawText(`${input.roleLabel}, ${input.recipientName}`.slice(0, 50), {
    x: 40,
    y: 212,
    size: 14,
    font: fontBold,
    color: rgb(0.68, 0.16, 0.28),
  });

  if (input.subDetail) {
    page.drawText(input.subDetail.slice(0, 68), {
      x: 40,
      y: 194,
      size: 9,
      font: fontRegular,
      color: rgb(0.35, 0.4, 0.48),
    });
  }

  // Heartfelt Message
  const msgLines = [
    "On this special day, the College Management, Principal, Faculty & Staff",
    "extend our warmest wishes for your health, happiness, and bright success.",
    "May the coming year bring you new milestones, wisdom, and joy!",
  ];
  let msgY = 160;
  for (const line of msgLines) {
    if (contentWidth > 0) {
      page.drawText(line, {
        x: 40,
        y: msgY,
        size: 10.5,
        font: fontItalic,
        color: rgb(0.2, 0.24, 0.3),
      });
    }
    msgY -= 17;
  }

  // Footer Signature
  page.drawLine({
    start: { x: 40, y: 82 },
    end: { x: width - 40, y: 82 },
    thickness: 0.75,
    color: rgb(0.84, 0.64, 0.16),
  });

  page.drawText("With Best Wishes,", {
    x: 40,
    y: 62,
    size: 9,
    font: fontRegular,
    color: rgb(0.35, 0.4, 0.48),
  });
  page.drawText(`Management & Administration — ${input.branding.name}`.slice(0, 62), {
    x: 40,
    y: 46,
    size: 10,
    font: fontBold,
    color: rgb(0.08, 0.2, 0.46),
  });
  page.drawText(`Date: ${input.todayStr}`, {
    x: width - 115,
    y: 46,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.4, 0.45, 0.52),
  });

  return pdfDoc.save();
}
