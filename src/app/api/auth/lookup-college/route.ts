import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { institutes, tenants } from "@/db/schema";
import { isValidCollegeIdFormat, normalizeCollegeId } from "@/lib/college-id";
import { checkRateLimit } from "@/lib/rate-limit";

const lookupSchema = z.object({
  collegeId: z.string().min(4).max(32),
  portal: z.enum(["STAFF", "STUDENT", "CONSULTANT"]),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const rl = checkRateLimit(`college-lookup:${ip}`, 15, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid College ID" }, { status: 400 });
  }

  const code = normalizeCollegeId(parsed.data.collegeId);
  if (!isValidCollegeIdFormat(code)) {
    return NextResponse.json({ error: "Invalid College ID" }, { status: 404 });
  }

  const [tenant] = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      tenantType: tenants.tenantType,
      status: tenants.status,
      logoUrl: tenants.logoUrl,
      signupPausedStaff: tenants.signupPausedStaff,
      signupPausedStudent: tenants.signupPausedStudent,
      signupPausedConsultant: tenants.signupPausedConsultant,
    })
    .from(tenants)
    .where(and(eq(tenants.tenantCode, code), isNull(tenants.deletedAt)))
    .limit(1);

  if (
    !tenant ||
    tenant.status === "SUSPENDED" ||
    tenant.status === "CANCELLED"
  ) {
    return NextResponse.json({ error: "Invalid College ID" }, { status: 404 });
  }

  const paused =
    (parsed.data.portal === "STAFF" && tenant.signupPausedStaff) ||
    (parsed.data.portal === "STUDENT" && tenant.signupPausedStudent) ||
    (parsed.data.portal === "CONSULTANT" && tenant.signupPausedConsultant);

  if (paused) {
    return NextResponse.json({ error: "Invalid College ID" }, { status: 404 });
  }

  const instList = await db
    .select({
      id: institutes.id,
      instituteCode: institutes.instituteCode,
      name: institutes.name,
      shortName: institutes.shortName,
    })
    .from(institutes)
    .where(
      and(
        eq(institutes.tenantId, tenant.id),
        eq(institutes.signupPaused, false),
        eq(institutes.isActive, true),
        isNull(institutes.deletedAt)
      )
    );

  return NextResponse.json({
    collegeName: tenant.name,
    tenantType: tenant.tenantType,
    logoUrl: tenant.logoUrl,
    institutes: instList,
  });
}
