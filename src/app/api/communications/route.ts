import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { requirePermission } from "@/lib/tenant-context";
import { sendNotification } from "@/lib/notifications";

export async function GET() {
  let ctx;
  try {
    ctx = await requirePermission("communications", "view");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const logs = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.tenantId, ctx.tenantId), isNull(notifications.deletedAt)))
    .orderBy(desc(notifications.createdAt))
    .limit(50);

  return NextResponse.json({ notifications: logs });
}

const sendSchema = z.object({
  segment: z.enum(["ALL", "STUDENT", "STAFF", "CONSULTANT"]),
  channel: z.enum(["IN_APP", "EMAIL", "WHATSAPP", "SMS"]),
  title: z.string().min(2),
  body: z.string().min(2),
});

export async function POST(req: NextRequest) {
  let ctx;
  try {
    ctx = await requirePermission("communications", "create");
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const targetUsers = await db
    .select({ id: users.id, email: users.email, mobile: users.mobile, accountType: users.accountType })
    .from(users)
    .where(and(eq(users.tenantId, ctx.tenantId), isNull(users.deletedAt)));

  const filtered = targetUsers.filter(
    (u) => parsed.data.segment === "ALL" || u.accountType === parsed.data.segment
  );

  for (const u of filtered) {
    await sendNotification({
      tenantId: ctx.tenantId,
      userId: u.id,
      toEmail: u.email,
      toPhone: u.mobile,
      channel: parsed.data.channel,
      title: parsed.data.title,
      body: parsed.data.body,
    });
  }

  return NextResponse.json({ sentCount: filtered.length });
}
