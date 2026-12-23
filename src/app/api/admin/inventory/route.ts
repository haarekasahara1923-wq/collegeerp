import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { z } from "zod";
import { db } from "@/db";
import { institutes, tenantSettings } from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";
import { formatPaise } from "@/lib/utils";
import { drawPremiumPdfHeader, getCollegeBranding } from "@/lib/pdf-branding";

export interface InventoryIssueLog {
  id: string;
  quantity: number;
  issuedTo: string;
  issueDate: string;
  remarks?: string;
}

export interface InventoryRegisterItem {
  id: string;
  itemCode: string;
  instituteId: string;
  category: "FURNITURE_FIXTURES" | "CONSUMABLES";
  productName: string;
  purchaseDate: string;
  unitCostPaise: number;
  purchasedQty: number;
  totalPricePaise: number;
  issuedQty: number;
  issuedTo: string;
  balanceQty: number;
  depreciationRatePct: number;
  vendorOrBillNo?: string;
  issueHistory: InventoryIssueLog[];
  createdAt: string;
}

function computeDepreciatedValue(item: InventoryRegisterItem): {
  yearsElapsed: number;
  depreciatedTotalPaise: number;
  balanceValuePaise: number;
} {
  const purchase = new Date(item.purchaseDate);
  const now = new Date();
  let yearsElapsed = 0;
  if (!Number.isNaN(purchase.getTime())) {
    const diffMs = Math.max(0, now.getTime() - purchase.getTime());
    yearsElapsed = Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000));
  }

  const grossBalancePaise = item.balanceQty * item.unitCostPaise;
  if (item.category !== "FURNITURE_FIXTURES" || item.depreciationRatePct <= 0) {
    return {
      yearsElapsed,
      depreciatedTotalPaise: item.totalPricePaise,
      balanceValuePaise: grossBalancePaise,
    };
  }

  // Year-wise Reducing Balance / WDV depreciation: Value * (1 - r)^years
  const factor = Math.pow(
    Math.max(0, 1 - item.depreciationRatePct / 100),
    yearsElapsed
  );
  return {
    yearsElapsed,
    depreciatedTotalPaise: Math.round(item.totalPricePaise * factor),
    balanceValuePaise: Math.round(grossBalancePaise * factor),
  };
}

async function getInventoryStore(tenantId: string) {
  const [row] = await db
    .select({ id: tenantSettings.id, statutoryConfig: tenantSettings.statutoryConfig })
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, tenantId))
    .limit(1);
  const cfg = (row?.statutoryConfig ?? {}) as Record<string, unknown>;
  const items = Array.isArray(cfg.inventoryRegister)
    ? (cfg.inventoryRegister as InventoryRegisterItem[])
    : [];
  return { rowId: row?.id ?? null, cfg, items };
}

async function saveInventoryStore(
  tenantId: string,
  rowId: string | null,
  cfg: Record<string, unknown>,
  items: InventoryRegisterItem[]
) {
  const nextCfg = { ...cfg, inventoryRegister: items };
  if (rowId) {
    await db
      .update(tenantSettings)
      .set({ statutoryConfig: nextCfg, updatedAt: new Date() })
      .where(eq(tenantSettings.id, rowId));
  } else {
    await db.insert(tenantSettings).values({
      tenantId,
      statutoryConfig: nextCfg,
    });
  }
}

export async function GET(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
    if (ctx.accountType !== "SUPER_ADMIN" && ctx.accountType !== "STAFF") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const categoryFilter = req.nextUrl.searchParams.get("category") || "";
  const instituteFilter = req.nextUrl.searchParams.get("instituteId") || "";
  const format = (req.nextUrl.searchParams.get("format") || "json").toLowerCase();

  const [{ items }, instList] = await Promise.all([
    getInventoryStore(ctx.tenantId),
    db
      .select({ id: institutes.id, name: institutes.name })
      .from(institutes)
      .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
  ]);

  const instMap = new Map(instList.map((i) => [i.id, i.name]));

  const filtered = items
    .filter((it) => {
      if (categoryFilter && it.category !== categoryFilter) return false;
      if (instituteFilter && it.instituteId !== instituteFilter) return false;
      return true;
    })
    .map((it) => {
      const dep = computeDepreciatedValue(it);
      return {
        ...it,
        instituteName: instMap.get(it.instituteId) ?? "College",
        ...dep,
      };
    });

  if (format === "pdf") {
    const branding = await getCollegeBranding(
      ctx.tenantId,
      instituteFilter || null
    );
    const pdfDoc = await PDFDocument.create();
    let page = pdfDoc.addPage([841.89, 595.28]); // A4 Landscape for rich Stock Register columns
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let y = 550;
    const drawHeader = async () => {
      y = await drawPremiumPdfHeader(
        pdfDoc,
        page,
        branding,
        `COLLEGE INVENTORY & STOCK REGISTER (${filtered.length} Items)`,
        categoryFilter === "FURNITURE_FIXTURES"
          ? "Section: Furniture & Fixtures"
          : categoryFilter === "CONSUMABLES"
          ? "Section: Consumables"
          : "Section: All Inventory (Furniture & Fixtures + Consumables)"
      );
      page.drawText("Code / Product", { x: 36, y, size: 8, font: fontBold });
      page.drawText("Section", { x: 175, y, size: 8, font: fontBold });
      page.drawText("Purchase Dt", { x: 265, y, size: 8, font: fontBold });
      page.drawText("Unit Cost", { x: 335, y, size: 8, font: fontBold });
      page.drawText("Qty", { x: 400, y, size: 8, font: fontBold });
      page.drawText("Total Price", { x: 435, y, size: 8, font: fontBold });
      page.drawText("Issued (To Whom)", { x: 510, y, size: 8, font: fontBold });
      page.drawText("Bal.", { x: 640, y, size: 8, font: fontBold });
      page.drawText("Depreciated Val.", { x: 685, y, size: 8, font: fontBold });
      y -= 15;
    };

    await drawHeader();

    for (const r of filtered) {
      if (y < 50) {
        page = pdfDoc.addPage([841.89, 595.28]);
        await drawHeader();
      }
      page.drawText(`${r.itemCode} ${r.productName}`.slice(0, 26), {
        x: 36,
        y,
        size: 7.5,
        font: fontRegular,
      });
      page.drawText(
        r.category === "FURNITURE_FIXTURES" ? "Furniture & Fix." : "Consumables",
        { x: 175, y, size: 7.5, font: fontRegular }
      );
      page.drawText(r.purchaseDate, { x: 265, y, size: 7.5, font: fontRegular });
      page.drawText(formatPaise(r.unitCostPaise), { x: 335, y, size: 7.5, font: fontRegular });
      page.drawText(String(r.purchasedQty), { x: 400, y, size: 7.5, font: fontRegular });
      page.drawText(formatPaise(r.totalPricePaise), { x: 435, y, size: 7.5, font: fontBold });
      page.drawText(
        `${r.issuedQty} (${r.issuedTo || "—"})`.slice(0, 24),
        { x: 510, y, size: 7.5, font: fontRegular }
      );
      page.drawText(String(r.balanceQty), {
        x: 640,
        y,
        size: 7.5,
        font: fontBold,
        color: r.balanceQty === 0 ? rgb(0.75, 0.1, 0.1) : rgb(0.1, 0.45, 0.2),
      });
      page.drawText(
        `${formatPaise(r.depreciatedTotalPaise)} (${r.yearsElapsed}y)`,
        { x: 685, y, size: 7.5, font: fontRegular }
      );
      y -= 15;
    }

    const bytes = await pdfDoc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="stock-register-${Date.now()
          .toString()
          .slice(-6)}.pdf"`,
      },
    });
  }

  return NextResponse.json({
    institutes: instList,
    items: filtered,
  });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ADD_PRODUCT"),
    instituteId: z.string().uuid(),
    category: z.enum(["FURNITURE_FIXTURES", "CONSUMABLES"]),
    productName: z.string().min(2),
    purchaseDate: z.string().min(4),
    unitCostPaise: z.number().int().min(0),
    purchasedQty: z.number().int().min(1),
    issuedQty: z.number().int().min(0).default(0),
    issuedTo: z.string().optional().default(""),
    depreciationRatePct: z.number().min(0).max(100).default(0),
    vendorOrBillNo: z.string().optional().default(""),
  }),
  z.object({
    action: z.literal("ISSUE_STOCK"),
    itemId: z.string().min(1),
    quantity: z.number().int().min(1),
    issuedTo: z.string().min(2),
    issueDate: z.string().min(4),
    remarks: z.string().optional().default(""),
  }),
  z.object({
    action: z.literal("DELETE_PRODUCT"),
    itemId: z.string().min(1),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
    if (ctx.accountType !== "SUPER_ADMIN" && ctx.accountType !== "STAFF") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const store = await getInventoryStore(ctx.tenantId);
  const d = parsed.data;

  if (d.action === "ADD_PRODUCT") {
    if (d.issuedQty > d.purchasedQty) {
      return NextResponse.json(
        { error: "Issued quantity cannot exceed purchased quantity." },
        { status: 400 }
      );
    }

    const totalPricePaise = d.unitCostPaise * d.purchasedQty;
    const balanceQty = d.purchasedQty - d.issuedQty;
    const prefix = d.category === "FURNITURE_FIXTURES" ? "FF" : "CON";
    const itemCode = `${prefix}-${Date.now().toString().slice(-5)}`;

    const newItem: InventoryRegisterItem = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemCode,
      instituteId: d.instituteId,
      category: d.category,
      productName: d.productName.trim(),
      purchaseDate: d.purchaseDate,
      unitCostPaise: d.unitCostPaise,
      purchasedQty: d.purchasedQty,
      totalPricePaise,
      issuedQty: d.issuedQty,
      issuedTo: d.issuedTo.trim(),
      balanceQty,
      depreciationRatePct:
        d.category === "FURNITURE_FIXTURES" ? d.depreciationRatePct : 0,
      vendorOrBillNo: d.vendorOrBillNo.trim() || undefined,
      issueHistory:
        d.issuedQty > 0
          ? [
              {
                id: `iss_${Date.now()}`,
                quantity: d.issuedQty,
                issuedTo: d.issuedTo.trim() || "Department",
                issueDate: d.purchaseDate,
                remarks: "Initial issue at purchase",
              },
            ]
          : [],
      createdAt: new Date().toISOString(),
    };

    await saveInventoryStore(ctx.tenantId, store.rowId, store.cfg, [
      newItem,
      ...store.items,
    ]);
    return NextResponse.json({ item: newItem });
  }

  if (d.action === "ISSUE_STOCK") {
    const idx = store.items.findIndex((x) => x.id === d.itemId);
    if (idx === -1) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    const item = store.items[idx];
    if (d.quantity > item.balanceQty) {
      return NextResponse.json(
        { error: `Only ${item.balanceQty} unit(s) available in balance.` },
        { status: 400 }
      );
    }

    const log: InventoryIssueLog = {
      id: `iss_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      quantity: d.quantity,
      issuedTo: d.issuedTo.trim(),
      issueDate: d.issueDate,
      remarks: d.remarks.trim() || undefined,
    };

    const nextIssuedTo = item.issuedTo
      ? item.issuedTo.includes(d.issuedTo.trim())
        ? item.issuedTo
        : `${item.issuedTo}, ${d.issuedTo.trim()}`
      : d.issuedTo.trim();

    store.items[idx] = {
      ...item,
      issuedQty: item.issuedQty + d.quantity,
      balanceQty: item.balanceQty - d.quantity,
      issuedTo: nextIssuedTo,
      issueHistory: [log, ...(item.issueHistory ?? [])],
    };

    await saveInventoryStore(ctx.tenantId, store.rowId, store.cfg, store.items);
    return NextResponse.json({ item: store.items[idx] });
  }

  // DELETE_PRODUCT
  const nextItems = store.items.filter((x) => x.id !== d.itemId);
  await saveInventoryStore(ctx.tenantId, store.rowId, store.cfg, nextItems);
  return NextResponse.json({ success: true });
}
