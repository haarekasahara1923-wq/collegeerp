import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { institutes, tenants } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { writeAuditLog } from "@/lib/audit";
import { getAllCampusLocations, saveInstituteCampusLocation } from "@/lib/geo";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("institutes", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [list, locs] = await Promise.all([
    db
      .select()
      .from(institutes)
      .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt))),
    getAllCampusLocations(ctx.tenantId),
  ]);

  const enriched = list.map((inst) => ({
    ...inst,
    campusLocation: locs[inst.id] ?? null,
  }));

  return NextResponse.json({ institutes: enriched });
}

const createInstituteSchema = z.object({
  name: z.string().min(2).max(200),
  shortName: z.string().min(2).max(32),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  pincode: z.string().max(12).optional().default(""),
  affiliationNumber: z.string().max(80).optional().default(""),
  aisheCode: z.string().max(40).optional().default(""),
  naacGrade: z.string().max(16).optional().default(""),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("institutes", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createInstituteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const [tenant] = await db
    .select({ tenantCode: tenants.tenantCode })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const existing = await db
    .select({ id: institutes.id })
    .from(institutes)
    .where(eq(institutes.tenantId, ctx.tenantId));

  const code = `${tenant?.tenantCode ?? "CLG"}-${String(existing.length + 1).padStart(2, "0")}`;

  const [created] = await db
    .insert(institutes)
    .values({
      tenantId: ctx.tenantId,
      instituteCode: code,
      name: parsed.data.name,
      shortName: parsed.data.shortName,
      city: parsed.data.city,
      state: parsed.data.state,
      pincode: parsed.data.pincode || null,
      affiliationNumber: parsed.data.affiliationNumber || null,
      aisheCode: parsed.data.aisheCode || null,
      naacGrade: parsed.data.naacGrade || null,
      createdBy: ctx.userId,
    })
    .returning();

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "INSTITUTE_CREATED",
    entityType: "institute",
    entityId: created.id,
    newValues: { instituteCode: code, name: created.name },
  });

  return NextResponse.json({ institute: created });
}

const updateProfileSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(200),
  shortName: z.string().min(1).max(32).optional(),
  address: z.string().max(500).optional().default(""),
  city: z.string().max(80).optional().default(""),
  state: z.string().max(80).optional().default(""),
  pincode: z.string().max(12).optional().default(""),
  email: z.string().max(160).optional().default(""),
  phone: z.string().max(20).optional().default(""),
  website: z.string().max(255).optional().default(""),
  affiliationNumber: z.string().max(80).optional().default(""),
  logoUrl: z.string().optional().nullable(),
  campusLat: z.number().min(-90).max(90).optional().nullable(),
  campusLng: z.number().min(-180).max(180).optional().nullable(),
  campusRadiusMeters: z.number().min(1).max(5000).optional().default(1),
  googleMapsUrl: z.string().max(500).optional().default(""),
});

export async function PATCH(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("institutes", "edit");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const d = parsed.data;
  const [updated] = await db
    .update(institutes)
    .set({
      name: d.name.trim(),
      ...(d.shortName ? { shortName: d.shortName.trim() } : {}),
      address: d.address.trim() || null,
      city: d.city.trim() || null,
      state: d.state.trim() || null,
      pincode: d.pincode.trim() || null,
      email: d.email.trim() || null,
      phone: d.phone.trim() || null,
      website: d.website.trim() || null,
      affiliationNumber: d.affiliationNumber.trim() || null,
      logoUrl: d.logoUrl ?? null,
      updatedAt: new Date(),
    })
    .where(and(eq(institutes.id, d.id), eq(institutes.tenantId, ctx.tenantId)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "College / Institute not found" }, { status: 404 });
  }

  if (d.campusLat != null && d.campusLng != null) {
    await saveInstituteCampusLocation(ctx.tenantId, updated.id, {
      lat: d.campusLat,
      lng: d.campusLng,
      radiusMeters: d.campusRadiusMeters ?? 1,
      googleMapsUrl: d.googleMapsUrl.trim() || undefined,
    });
  } else if (d.campusLat === null && d.campusLng === null) {
    await saveInstituteCampusLocation(ctx.tenantId, updated.id, null);
  }

  await writeAuditLog({
    tenantId: ctx.tenantId,
    actorUserId: ctx.userId,
    actorAccountType: ctx.accountType,
    action: "COLLEGE_PROFILE_UPDATED",
    entityType: "institute",
    entityId: updated.id,
    newValues: { name: updated.name, affiliationNumber: updated.affiliationNumber },
  });

  return NextResponse.json({ institute: updated });
}
