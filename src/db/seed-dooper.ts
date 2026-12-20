import bcrypt from "bcryptjs";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "./index";
import { plans, users } from "./schema";
import { env } from "@/lib/env";

async function seedDooper() {
  console.log("Seeding SaaS plans & single DOOPER_ADMIN...");

  const defaultPlans = [
    {
      code: "STARTER",
      name: "Starter Campus",
      description: "Up to 1 institute and 1,000 students",
      monthlyPricePaise: 999900,
      annualPricePaise: 9999000,
      perStudentPaise: 2500,
      maxInstitutes: 1,
      maxStudents: 1000,
      maxStorageMb: 10240,
      enabledModules: ["academics", "sis", "admissions", "fees", "attendance", "exams"],
    },
    {
      code: "GROWTH",
      name: "Growth College Group",
      description: "Up to 6 colleges, Consultant Commissions & Payroll",
      monthlyPricePaise: 2499900,
      annualPricePaise: 24999000,
      perStudentPaise: 2000,
      maxInstitutes: 6,
      maxStudents: 10000,
      maxStorageMb: 51200,
      enabledModules: [
        "academics",
        "sis",
        "admissions",
        "consultants",
        "fees",
        "accounting",
        "attendance",
        "lms",
        "exams",
        "hr_payroll",
      ],
    },
    {
      code: "ENTERPRISE",
      name: "University Enterprise",
      description: "Unlimited institutes, NAAC/NIRF/AISHE, Razorpay Route & Custom Domain",
      monthlyPricePaise: 5999900,
      annualPricePaise: 59999000,
      perStudentPaise: 1500,
      maxInstitutes: 50,
      maxStudents: 100000,
      maxStorageMb: 204800,
      enabledModules: ["ALL"],
    },
  ];

  for (const p of defaultPlans) {
    await db
      .insert(plans)
      .values(p)
      .onConflictDoNothing({ target: plans.code });
  }

  const existingDooper = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.accountType, "DOOPER_ADMIN"), isNull(users.deletedAt)))
    .limit(1);

  if (existingDooper.length > 0) {
    console.log("DOOPER_ADMIN already exists. Skipping creation (singleton enforced).");
    return;
  }

  const email = env.DOOPER_ADMIN_EMAIL.toLowerCase();
  const passwordHash =
    env.DOOPER_ADMIN_PASSWORD_HASH || (await bcrypt.hash("Dooper@2026#Admin", 12));

  await db.insert(users).values({
    tenantId: null,
    accountType: "DOOPER_ADMIN",
    status: "ACTIVE",
    fullName: "Dooper Platform Owner",
    email,
    passwordHash,
  });

  console.log(`DOOPER_ADMIN created for ${email}`);
}

seedDooper()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
