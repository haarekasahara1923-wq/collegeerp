import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  institutes,
  roles,
  tenants,
  tenantSettings,
  users,
} from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("settings", "export");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);

  const [settings] = await db
    .select()
    .from(tenantSettings)
    .where(eq(tenantSettings.tenantId, ctx.tenantId))
    .limit(1);

  const instList = await db
    .select()
    .from(institutes)
    .where(and(eq(institutes.tenantId, ctx.tenantId), isNull(institutes.deletedAt)));

  const userList = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      accountType: users.accountType,
      status: users.status,
      email: users.email,
      mobile: users.mobile,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(and(eq(users.tenantId, ctx.tenantId), isNull(users.deletedAt)));

  const roleList = await db
    .select()
    .from(roles)
    .where(and(eq(roles.tenantId, ctx.tenantId), isNull(roles.deletedAt)));

  const logs = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.tenantId, ctx.tenantId));

  const payload = {
    exportedAt: new Date().toISOString(),
    tenant,
    settings,
    institutes: instList,
    users: userList,
    roles: roleList,
    auditLogs: logs,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="collegeos-export-${tenant?.tenantCode ?? "tenant"}.json"`,
    },
  });
}
