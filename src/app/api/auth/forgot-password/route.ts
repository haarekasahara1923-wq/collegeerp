import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { passwordResetRequests, tenants, users } from "@/db/schema";
import { normalizeCollegeId } from "@/lib/college-id";
import { writeAuditLog } from "@/lib/audit";

const forgotSchema = z.object({
  collegeId: z.string().min(4),
  identifier: z.string().min(3),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = forgotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const code = normalizeCollegeId(parsed.data.collegeId);
  const idVal = parsed.data.identifier.trim();

  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(and(eq(tenants.tenantCode, code), isNull(tenants.deletedAt)))
    .limit(1);

  if (tenant) {
    const [user] = await db
      .select({ id: users.id, accountType: users.accountType })
      .from(users)
      .where(
        and(
          eq(users.tenantId, tenant.id),
          or(eq(users.email, idVal.toLowerCase()), eq(users.mobile, idVal)),
          isNull(users.deletedAt)
        )
      )
      .limit(1);

    if (user && user.accountType !== "DOOPER_ADMIN") {
      await db.insert(passwordResetRequests).values({
        tenantId: tenant.id,
        userId: user.id,
        identifier: idVal,
        status: "PENDING",
      });

      await writeAuditLog({
        tenantId: tenant.id,
        actorUserId: user.id,
        actorAccountType: user.accountType,
        action: "PASSWORD_RESET_REQUESTED",
        entityType: "user",
        entityId: user.id,
      });
    }
  }

  return NextResponse.json({
    success: true,
    message:
      "If your account exists, a password reset request has been sent to your College Super Admin.",
  });
}
