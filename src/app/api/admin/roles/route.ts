import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { rolePermissions, roles } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { RBAC_ACTIONS, RBAC_RESOURCES } from "@/lib/rbac";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("roles", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const roleList = await db
    .select()
    .from(roles)
    .where(and(eq(roles.tenantId, ctx.tenantId), isNull(roles.deletedAt)));

  const perms = await db
    .select()
    .from(rolePermissions)
    .where(and(eq(rolePermissions.tenantId, ctx.tenantId), isNull(rolePermissions.deletedAt)));

  return NextResponse.json({
    roles: roleList,
    permissions: perms,
    resources: RBAC_RESOURCES,
    actions: RBAC_ACTIONS,
  });
}

const createRoleSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(64),
  description: z.string().max(500).optional().default(""),
  permissions: z.array(
    z.object({
      resource: z.enum(RBAC_RESOURCES),
      action: z.enum(RBAC_ACTIONS),
    })
  ),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("roles", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role data" }, { status: 400 });
  }

  const [createdRole] = await db
    .insert(roles)
    .values({
      tenantId: ctx.tenantId,
      code: parsed.data.code.toUpperCase().replace(/\s+/g, "_"),
      name: parsed.data.name,
      description: parsed.data.description,
      isSystemTemplate: false,
      createdBy: ctx.userId,
    })
    .returning();

  if (parsed.data.permissions.length > 0) {
    await db.insert(rolePermissions).values(
      parsed.data.permissions.map((p) => ({
        tenantId: ctx.tenantId,
        roleId: createdRole.id,
        resource: p.resource,
        action: p.action,
        createdBy: ctx.userId,
      }))
    );
  }

  return NextResponse.json({ role: createdRole });
}
