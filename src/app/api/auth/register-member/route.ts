import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { approvalRequests, institutes, tenants, users } from "@/db/schema";
import { isValidCollegeIdFormat, normalizeCollegeId } from "@/lib/college-id";
import { checkRateLimit } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";

const memberSchema = z
  .object({
    collegeId: z.string().min(4),
    instituteId: z.string().uuid(),
    portal: z.enum(["STAFF", "STUDENT", "GUARDIAN", "CONSULTANT"]),
    fullName: z.string().min(2).max(160),
    userIdType: z.enum(["EMAIL", "MOBILE"]),
    userIdValue: z.string().min(3).max(160),
    password: z.string().min(8).max(100),
    confirmPassword: z.string().min(8).max(100),
    metadata: z.record(z.string(), z.unknown()).optional().default({}),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const rl = checkRateLimit(`member-signup:${ip}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many sign-up attempts" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = memberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { collegeId, instituteId, portal, fullName, userIdType, userIdValue, password, metadata } =
    parsed.data;

  const code = normalizeCollegeId(collegeId);
  if (!isValidCollegeIdFormat(code)) {
    return NextResponse.json({ error: "Invalid College ID" }, { status: 400 });
  }

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.tenantCode, code), isNull(tenants.deletedAt)))
    .limit(1);

  if (!tenant || tenant.status === "SUSPENDED" || tenant.status === "CANCELLED") {
    return NextResponse.json({ error: "Invalid College ID" }, { status: 404 });
  }

  const [inst] = await db
    .select()
    .from(institutes)
    .where(
      and(
        eq(institutes.id, instituteId),
        eq(institutes.tenantId, tenant.id),
        eq(institutes.signupPaused, false),
        isNull(institutes.deletedAt)
      )
    )
    .limit(1);

  if (!inst) {
    return NextResponse.json({ error: "Selected institute is unavailable" }, { status: 400 });
  }

  const cleanId = userIdValue.trim();
  const emailVal = userIdType === "EMAIL" ? cleanId.toLowerCase() : null;
  const mobileVal = userIdType === "MOBILE" ? cleanId : null;

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.tenantId, tenant.id),
        emailVal ? eq(users.email, emailVal) : eq(users.mobile, mobileVal ?? ""),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      { error: "An account with this User ID already exists in this college." },
      { status: 409 }
    );
  }

  const autoApprove =
    (portal === "STAFF" && tenant.autoApproveStaff) ||
    ((portal === "STUDENT" || portal === "GUARDIAN") && tenant.autoApproveStudent) ||
    (portal === "CONSULTANT" && tenant.autoApproveConsultant);

  const passwordHash = await bcrypt.hash(password, 12);

  const [newUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      accountType: portal,
      status: autoApprove ? "ACTIVE" : "PENDING_APPROVAL",
      fullName,
      email: emailVal,
      mobile: mobileVal,
      passwordHash,
      defaultInstituteId: inst.id,
      profileMetadata: metadata,
    })
    .returning();

  await db.insert(approvalRequests).values({
    tenantId: tenant.id,
    userId: newUser.id,
    instituteId: inst.id,
    accountType: portal,
    status: autoApprove ? "APPROVED" : "PENDING",
    submittedData: {
      fullName,
      email: emailVal,
      mobile: mobileVal,
      instituteName: inst.name,
      ...metadata,
    },
  });

  await writeAuditLog({
    tenantId: tenant.id,
    actorUserId: newUser.id,
    actorAccountType: portal,
    action: "MEMBER_SIGNUP",
    entityType: "user",
    entityId: newUser.id,
    newValues: { status: newUser.status, instituteId: inst.id },
  });

  return NextResponse.json({
    success: true,
    status: newUser.status,
    message: autoApprove
      ? "Account created and activated. You can sign in now."
      : "Registration submitted! Your account is pending approval by your College Admin.",
  });
}
