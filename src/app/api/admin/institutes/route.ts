import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { institutes, tenants } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("institutes", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const list = await db
    .select()
    .from(institutes)
    .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt)));

  return NextResponse.json({ institutes: list });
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
