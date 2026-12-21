import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { db } from "@/db";
import { commissionLedgerEntries, consultants } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { formatDate, formatPaise } from "@/lib/utils";
import { drawPremiumPdfHeader, getCollegeBranding } from "@/lib/pdf-branding";

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("consultants", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const scope = req.nextUrl.searchParams.get("scope");
  const consultantId = req.nextUrl.searchParams.get("consultantId");

  if (scope === "all") {
    const allConsultants = await db
      .select()
      .from(consultants)
      .where(and(eq(consultants.tenantId, ctx.tenantId), isNull(consultants.deletedAt)));
    const consMap = new Map(allConsultants.map((c) => [c.id, c]));

    const entries = await db
      .select()
      .from(commissionLedgerEntries)
      .where(
        and(
          eq(commissionLedgerEntries.tenantId, ctx.tenantId),
          isNull(commissionLedgerEntries.deletedAt)
        )
      )
      .orderBy(desc(commissionLedgerEntries.createdAt));

    const branding = await getCollegeBranding(ctx.tenantId, null);
    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let y = 795;
    const drawHeader = async () => {
      y = await drawPremiumPdfHeader(
        pdfDoc,
        page,
        branding,
        `CONSOLIDATED COMMISSION LEDGER — ALL CONSULTANTS (${entries.length} Entries)`
      );
      page.drawText("Date", { x: 40, y, size: 8.5, font: fontBold });
      page.drawText("Consultant", { x: 100, y, size: 8.5, font: fontBold });
      page.drawText("Type", { x: 215, y, size: 8.5, font: fontBold });
      page.drawText("Amount", { x: 290, y, size: 8.5, font: fontBold });
      page.drawText("Balance", { x: 365, y, size: 8.5, font: fontBold });
      page.drawText("Narration", { x: 440, y, size: 8.5, font: fontBold });
      y -= 16;
    };

    await drawHeader();
    for (const e of entries) {
      if (y < 55) {
        page = pdfDoc.addPage([595.28, 841.89]);
        await drawHeader();
      }
      const c = consMap.get(e.consultantId);
      page.drawText(formatDate(e.createdAt), { x: 40, y, size: 8, font: fontRegular });
      page.drawText((c?.name ?? "Consultant").slice(0, 20), { x: 100, y, size: 8, font: fontRegular });
      page.drawText(e.entryType, { x: 215, y, size: 8, font: fontRegular });
      page.drawText(formatPaise(e.amountPaise), { x: 290, y, size: 8, font: fontRegular });
      page.drawText(formatPaise(e.runningBalancePaise), { x: 365, y, size: 8, font: fontBold });
      page.drawText(e.narration.slice(0, 28), { x: 440, y, size: 7.5, font: fontRegular });
      y -= 16;
    }

    const bytes = await pdfDoc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="all-consultants-commission-ledger.pdf"`,
      },
    });
  }

  if (!consultantId) {
    return NextResponse.json({ error: "consultantId or scope=all required" }, { status: 400 });
  }

  const [consultant] = await db
    .select()
    .from(consultants)
    .where(and(eq(consultants.id, consultantId), eq(consultants.tenantId, ctx.tenantId)))
    .limit(1);

  if (!consultant) {
    return NextResponse.json({ error: "Consultant not found" }, { status: 404 });
  }

  const entries = await db
    .select()
    .from(commissionLedgerEntries)
    .where(
      and(
        eq(commissionLedgerEntries.tenantId, ctx.tenantId),
        eq(commissionLedgerEntries.consultantId, consultant.id)
      )
    )
    .orderBy(desc(commissionLedgerEntries.createdAt));

  const branding = await getCollegeBranding(ctx.tenantId, null);
  const pdfDoc = await PDFDocument.create();
  let page = pdfDoc.addPage([595.28, 841.89]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let y = 795;
  const drawHeader = async () => {
    y = await drawPremiumPdfHeader(
      pdfDoc,
      page,
      branding,
      `COMMISSION LEDGER — ${consultant.name}`,
      `Mobile: ${consultant.phone} | Ref: ${consultant.referralCode}`
    );
    page.drawText("Date", { x: 40, y, size: 8.5, font: fontBold });
    page.drawText("Type", { x: 110, y, size: 8.5, font: fontBold });
    page.drawText("Amount", { x: 195, y, size: 8.5, font: fontBold });
    page.drawText("Balance", { x: 275, y, size: 8.5, font: fontBold });
    page.drawText("Status", { x: 355, y, size: 8.5, font: fontBold });
    page.drawText("Narration", { x: 420, y, size: 8.5, font: fontBold });
    y -= 16;
  };

  await drawHeader();
  for (const e of entries) {
    if (y < 55) {
      page = pdfDoc.addPage([595.28, 841.89]);
      await drawHeader();
    }
    page.drawText(formatDate(e.createdAt), { x: 40, y, size: 8, font: fontRegular });
    page.drawText(e.entryType, { x: 110, y, size: 8, font: fontRegular });
    page.drawText(formatPaise(e.amountPaise), { x: 195, y, size: 8, font: fontRegular });
    page.drawText(formatPaise(e.runningBalancePaise), { x: 275, y, size: 8, font: fontBold });
    page.drawText(e.status, { x: 355, y, size: 8, font: fontRegular });
    page.drawText(e.narration.slice(0, 32), { x: 420, y, size: 7.5, font: fontRegular });
    y -= 16;
  }

  const pdfBytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="commission-statement-${consultant.referralCode}.pdf"`,
    },
  });
}
