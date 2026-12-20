import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "./index";
import {
  institutes,
  rolePermissions,
  roles,
  tenants,
  tenantSettings,
  userRoles,
  users,
} from "./schema";
import { generateCollegeId } from "@/lib/college-id";
import { DEFAULT_ROLE_TEMPLATES } from "@/lib/rbac";

async function createDemoTenant(params: {
  slug: string;
  name: string;
  tenantType: "UNIVERSITY" | "COLLEGE_GROUP";
  affiliatingUniversityName?: string;
  affiliationCode?: string;
  officialEmail: string;
  officialPhone: string;
  adminName: string;
  adminEmail: string;
  institutes: Array<{
    name: string;
    shortName: string;
    city: string;
    state: string;
    aisheCode: string;
    affiliationNumber?: string;
  }>;
}) {
  const existing = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, params.slug))
    .limit(1);

  if (existing.length > 0) {
    console.log(`Tenant ${params.slug} already exists, skipping.`);
    return;
  }

  const tenantCode = generateCollegeId("CLG");
  const [tenant] = await db
    .insert(tenants)
    .values({
      tenantCode,
      slug: params.slug,
      name: params.name,
      tenantType: params.tenantType,
      status: "ACTIVE",
      affiliatingUniversityName: params.affiliatingUniversityName ?? null,
      affiliationCode: params.affiliationCode ?? null,
      officialEmail: params.officialEmail,
      officialPhone: params.officialPhone,
    })
    .returning();

  await db.insert(tenantSettings).values({
    tenantId: tenant.id,
    onboardingCompleted: true,
    onboardingStep: 5,
  });

  const createdInsts = [];
  for (let i = 0; i < params.institutes.length; i++) {
    const inst = params.institutes[i];
    const [row] = await db
      .insert(institutes)
      .values({
        tenantId: tenant.id,
        instituteCode: `${tenantCode}-${String(i + 1).padStart(2, "0")}`,
        name: inst.name,
        shortName: inst.shortName,
        city: inst.city,
        state: inst.state,
        aisheCode: inst.aisheCode,
        affiliationNumber: inst.affiliationNumber ?? null,
      })
      .returning();
    createdInsts.push(row);
  }

  const roleMap = new Map<string, string>();
  for (const tpl of DEFAULT_ROLE_TEMPLATES) {
    const [roleRow] = await db
      .insert(roles)
      .values({
        tenantId: tenant.id,
        code: tpl.code,
        name: tpl.name,
        description: tpl.description,
        isSystemTemplate: true,
      })
      .returning();
    roleMap.set(tpl.code, roleRow.id);

    const permRows = tpl.permissions.flatMap((p) =>
      p.actions.map((action) => ({
        tenantId: tenant.id,
        roleId: roleRow.id,
        resource: p.resource,
        action,
      }))
    );
    if (permRows.length > 0) {
      await db.insert(rolePermissions).values(permRows);
    }
  }

  const passHash = await bcrypt.hash("College@2026", 12);
  await db.insert(users).values({
    tenantId: tenant.id,
    accountType: "SUPER_ADMIN",
    status: "ACTIVE",
    fullName: params.adminName,
    email: params.adminEmail,
    mobile: params.officialPhone,
    passwordHash: passHash,
    defaultInstituteId: createdInsts[0]?.id ?? null,
  });

  // Demo Faculty Staff User
  const [staffUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      accountType: "STAFF",
      status: "ACTIVE",
      fullName: "Dr. Ananya Sharma",
      email: `faculty.${params.slug}@collegeos.in`,
      passwordHash: passHash,
      defaultInstituteId: createdInsts[0]?.id ?? null,
    })
    .returning();

  const facultyRoleId = roleMap.get("FACULTY");
  if (facultyRoleId && createdInsts[0]) {
    await db.insert(userRoles).values({
      tenantId: tenant.id,
      userId: staffUser.id,
      roleId: facultyRoleId,
      instituteId: createdInsts[0].id,
    });
  }

  // Demo Student User
  await db.insert(users).values({
    tenantId: tenant.id,
    accountType: "STUDENT",
    status: "ACTIVE",
    fullName: "Aarav Verma",
    email: `student.${params.slug}@collegeos.in`,
    passwordHash: passHash,
    defaultInstituteId: createdInsts[0]?.id ?? null,
  });

  // Demo Consultant User
  await db.insert(users).values({
    tenantId: tenant.id,
    accountType: "CONSULTANT",
    status: "ACTIVE",
    fullName: "Rajesh Career Associates",
    email: `consultant.${params.slug}@collegeos.in`,
    passwordHash: passHash,
    defaultInstituteId: createdInsts[0]?.id ?? null,
  });

  console.log(`Seeded ${params.name} (${tenantCode})`);
}

async function main() {
  await createDemoTenant({
    slug: "vikramaditya-univ",
    name: "Vikramaditya State University",
    tenantType: "UNIVERSITY",
    officialEmail: "registrar@vsu.ac.in",
    officialPhone: "9826011111",
    adminName: "Prof. R. K. Deshmukh",
    adminEmail: "admin@vsu.ac.in",
    institutes: [
      { name: "School of Engineering & Technology", shortName: "VSU-SOET", city: "Bhopal", state: "Madhya Pradesh", aisheCode: "U-0281-ENG" },
      { name: "School of Management & Commerce", shortName: "VSU-SOMC", city: "Bhopal", state: "Madhya Pradesh", aisheCode: "U-0281-MGT" },
      { name: "School of Legal Studies", shortName: "VSU-SOLS", city: "Bhopal", state: "Madhya Pradesh", aisheCode: "U-0281-LAW" },
    ],
  });

  await createDemoTenant({
    slug: "saraswati-group",
    name: "Saraswati Vidya Group of Institutions",
    tenantType: "COLLEGE_GROUP",
    affiliatingUniversityName: "Rajiv Gandhi Proudyogiki Vishwavidyalaya (RGPV)",
    affiliationCode: "RGPV-AFF-2026",
    officialEmail: "director@saraswatigroup.edu.in",
    officialPhone: "9826022222",
    adminName: "Shri Vivek Tiwari",
    adminEmail: "admin@saraswatigroup.edu.in",
    institutes: [
      { name: "Saraswati Institute of Technology", shortName: "SIT", city: "Indore", state: "Madhya Pradesh", aisheCode: "C-36101", affiliationNumber: "AFF-101" },
      { name: "Saraswati College of Pharmacy", shortName: "SCP", city: "Indore", state: "Madhya Pradesh", aisheCode: "C-36102", affiliationNumber: "AFF-102" },
      { name: "Saraswati College of Management", shortName: "SCM", city: "Ujjain", state: "Madhya Pradesh", aisheCode: "C-36103", affiliationNumber: "AFF-103" },
      { name: "Saraswati Arts & Science College", shortName: "SASC", city: "Dewas", state: "Madhya Pradesh", aisheCode: "C-36104", affiliationNumber: "AFF-104" },
      { name: "Saraswati Polytechnic Institute", shortName: "SPI", city: "Indore", state: "Madhya Pradesh", aisheCode: "C-36105", affiliationNumber: "AFF-105" },
      { name: "Saraswati College of Law", shortName: "SCL", city: "Bhopal", state: "Madhya Pradesh", aisheCode: "C-36106", affiliationNumber: "AFF-106" },
    ],
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
