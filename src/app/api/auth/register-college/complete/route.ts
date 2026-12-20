import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  draftRegistrations,
  institutes,
  rolePermissions,
  roles,
  tenants,
  tenantSettings,
  users,
} from "@/db/schema";
import { generateCollegeId } from "@/lib/college-id";
import { DEFAULT_ROLE_TEMPLATES } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";

const step2Schema = z
  .object({
    draftToken: z.string().min(16),
    userIdType: z.enum(["EMAIL", "MOBILE"]),
    userIdValue: z.string().min(3).max(160),
    password: z.string().min(8).max(100),
    confirmPassword: z.string().min(8).max(100),
    dpdpAccepted: z.literal(true),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

interface DraftInstitute {
  name: string;
  shortName: string;
  city: string;
  state: string;
  pincode?: string;
  affiliationNumber?: string;
  aisheCode?: string;
}

interface DraftPayload {
  tenantType: "UNIVERSITY" | "COLLEGE_GROUP";
  organisationName: string;
  affiliatingUniversityName?: string;
  affiliationCode?: string;
  officialEmail: string;
  officialPhone: string;
  gstin?: string;
  pan?: string;
  adminFullName: string;
  adminDesignation: string;
  adminMobile: string;
  adminEmail?: string;
  institutes: DraftInstitute[];
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) +
    "-" +
    Math.random().toString(36).slice(2, 6)
  );
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = step2Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { draftToken, userIdType, userIdValue, password } = parsed.data;
  const cleanId = userIdValue.trim();

  if (userIdType === "EMAIL" && !z.string().email().safeParse(cleanId).success) {
    return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
  }
  if (userIdType === "MOBILE" && !/^[6-9]\d{9}$/.test(cleanId)) {
    return NextResponse.json({ error: "Invalid 10-digit Indian mobile number" }, { status: 400 });
  }

  const [draft] = await db
    .select()
    .from(draftRegistrations)
    .where(and(eq(draftRegistrations.token, draftToken), gt(draftRegistrations.expiresAt, new Date())))
    .limit(1);

  if (!draft) {
    return NextResponse.json(
      { error: "Registration draft expired or not found. Please start Step 1 again." },
      { status: 404 }
    );
  }

  const payload = draft.payload as unknown as DraftPayload;
  const tenantCode = generateCollegeId("CLG");
  const slug = slugify(payload.organisationName);
  const passwordHash = await bcrypt.hash(password, 12);

  const [createdTenant] = await db
    .insert(tenants)
    .values({
      tenantCode,
      slug,
      name: payload.organisationName,
      tenantType: payload.tenantType,
      status: "TRIAL",
      affiliatingUniversityName: payload.affiliatingUniversityName || null,
      affiliationCode: payload.affiliationCode || null,
      officialEmail: payload.officialEmail.toLowerCase(),
      officialPhone: payload.officialPhone,
      gstin: payload.gstin || null,
      pan: payload.pan || null,
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    })
    .returning();

  await db.insert(tenantSettings).values({
    tenantId: createdTenant.id,
    onboardingCompleted: false,
    onboardingStep: 1,
    dpdpConsentText: "Accepted at registration under DPDP Act 2023",
  });

  const createdInstitutes = [];
  for (let i = 0; i < payload.institutes.length; i++) {
    const inst = payload.institutes[i];
    const instCode = `${tenantCode}-${String(i + 1).padStart(2, "0")}`;
    const [row] = await db
      .insert(institutes)
      .values({
        tenantId: createdTenant.id,
        instituteCode: instCode,
        name: inst.name,
        shortName: inst.shortName,
        city: inst.city,
        state: inst.state,
        pincode: inst.pincode || null,
        affiliationNumber: inst.affiliationNumber || null,
        aisheCode: inst.aisheCode || null,
      })
      .returning();
    createdInstitutes.push(row);
  }

  // Create default role templates
  for (const tpl of DEFAULT_ROLE_TEMPLATES) {
    const [roleRow] = await db
      .insert(roles)
      .values({
        tenantId: createdTenant.id,
        code: tpl.code,
        name: tpl.name,
        description: tpl.description,
        isSystemTemplate: true,
      })
      .returning();

    const permRows = tpl.permissions.flatMap((p) =>
      p.actions.map((action) => ({
        tenantId: createdTenant.id,
        roleId: roleRow.id,
        resource: p.resource,
        action,
      }))
    );
    if (permRows.length > 0) {
      await db.insert(rolePermissions).values(permRows);
    }
  }

  const [adminUser] = await db
    .insert(users)
    .values({
      tenantId: createdTenant.id,
      accountType: "SUPER_ADMIN",
      status: "ACTIVE",
      fullName: payload.adminFullName,
      email:
        userIdType === "EMAIL"
          ? cleanId.toLowerCase()
          : payload.adminEmail?.toLowerCase() || null,
      mobile: userIdType === "MOBILE" ? cleanId : payload.adminMobile,
      passwordHash,
      defaultInstituteId: createdInstitutes[0]?.id ?? null,
      profileMetadata: { designation: payload.adminDesignation },
    })
    .returning();

  await db.delete(draftRegistrations).where(eq(draftRegistrations.id, draft.id));

  await writeAuditLog({
    tenantId: createdTenant.id,
    actorUserId: adminUser.id,
    actorAccountType: "SUPER_ADMIN",
    action: "COLLEGE_REGISTERED",
    entityType: "tenant",
    entityId: createdTenant.id,
    newValues: { tenantCode, organisationName: payload.organisationName },
  });

  return NextResponse.json({
    success: true,
    tenantId: createdTenant.id,
    collegeId: tenantCode,
    organisationName: createdTenant.name,
    institutes: createdInstitutes.map((i) => ({
      id: i.id,
      code: i.instituteCode,
      name: i.name,
    })),
  });
}
