import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  grievances,
  hostelRooms,
  institutes,
  inventoryItems,
  libraryItems,
  placements,
  transportRoutes,
} from "@/db/schema";
import { requireTenantSession } from "@/lib/tenant-context";

export async function GET() {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [rooms, routes, books, inventory, drives, grievanceList, instList] =
    await Promise.all([
      db
        .select()
        .from(hostelRooms)
        .where(and(eq(hostelRooms.tenantId, ctx.tenantId), isNull(hostelRooms.deletedAt))),
      db
        .select()
        .from(transportRoutes)
        .where(
          and(eq(transportRoutes.tenantId, ctx.tenantId), isNull(transportRoutes.deletedAt))
        ),
      db
        .select()
        .from(libraryItems)
        .where(and(eq(libraryItems.tenantId, ctx.tenantId), isNull(libraryItems.deletedAt))),
      db
        .select()
        .from(inventoryItems)
        .where(
          and(eq(inventoryItems.tenantId, ctx.tenantId), isNull(inventoryItems.deletedAt))
        ),
      db
        .select()
        .from(placements)
        .where(and(eq(placements.tenantId, ctx.tenantId), isNull(placements.deletedAt)))
        .orderBy(desc(placements.createdAt)),
      db
        .select()
        .from(grievances)
        .where(and(eq(grievances.tenantId, ctx.tenantId), isNull(grievances.deletedAt)))
        .orderBy(desc(grievances.createdAt)),
      db
        .select({ id: institutes.id, name: institutes.name })
        .from(institutes)
        .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
    ]);

  return NextResponse.json({
    hostelRooms: rooms,
    transportRoutes: routes,
    libraryItems: books,
    inventoryItems: inventory,
    placements: drives,
    grievances: grievanceList,
    institutes: instList,
  });
}

const postSchema = z.discriminatedUnion("module", [
  z.object({
    module: z.literal("HOSTEL"),
    instituteId: z.string().uuid(),
    hostelName: z.string().min(2),
    roomNumber: z.string().min(1),
    capacity: z.number().int().min(1).default(2),
  }),
  z.object({
    module: z.literal("TRANSPORT"),
    instituteId: z.string().uuid(),
    routeName: z.string().min(2),
    vehicleNumber: z.string().min(2),
    driverName: z.string().min(2),
  }),
  z.object({
    module: z.literal("LIBRARY"),
    instituteId: z.string().uuid(),
    accessionNumber: z.string().min(2),
    title: z.string().min(2),
    author: z.string().min(2),
  }),
  z.object({
    module: z.literal("PLACEMENT"),
    instituteId: z.string().uuid(),
    companyName: z.string().min(2),
    driveDate: z.string().min(4),
    packageLpaX100: z.number().int().min(100),
    selectedCount: z.number().int().min(0),
  }),
  z.object({
    module: z.literal("GRIEVANCE"),
    category: z.enum(["GENERAL", "ANTI_RAGGING", "ICC"]),
    title: z.string().min(2),
    description: z.string().min(4),
    isConfidential: z.boolean().default(true),
  }),
]);

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requireTenantSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  if (d.module === "HOSTEL") {
    const [row] = await db
      .insert(hostelRooms)
      .values({ ...d, tenantId: ctx.tenantId, createdBy: ctx.userId })
      .returning();
    return NextResponse.json({ created: row });
  }
  if (d.module === "TRANSPORT") {
    const [row] = await db
      .insert(transportRoutes)
      .values({ ...d, tenantId: ctx.tenantId, createdBy: ctx.userId })
      .returning();
    return NextResponse.json({ created: row });
  }
  if (d.module === "LIBRARY") {
    const [row] = await db
      .insert(libraryItems)
      .values({ ...d, tenantId: ctx.tenantId, createdBy: ctx.userId })
      .returning();
    return NextResponse.json({ created: row });
  }
  if (d.module === "PLACEMENT") {
    const [row] = await db
      .insert(placements)
      .values({ ...d, tenantId: ctx.tenantId, createdBy: ctx.userId })
      .returning();
    return NextResponse.json({ created: row });
  }

  const [row] = await db
    .insert(grievances)
    .values({ ...d, tenantId: ctx.tenantId, createdBy: ctx.userId })
    .returning();
  return NextResponse.json({ created: row });
}
