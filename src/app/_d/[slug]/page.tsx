import { notFound } from "next/navigation";
import { desc, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { plans, tenants } from "@/db/schema";
import { env } from "@/lib/env";
import { DooperClient } from "@/components/dooper/dooper-client";

export const dynamic = "force-dynamic";

export default async function HiddenDooperPage({
  params,
}: {
  params: { slug: string };
}) {
  const expectedPath = env.DOOPER_ADMIN_PATH || "/_d/super-secret-dooper-9x7k2m";
  const expectedSlug = expectedPath.replace(/^\/_d\//, "");

  if (params.slug !== expectedSlug) {
    notFound();
  }

  const session = await auth();
  const isDooper = session?.user?.accountType === "DOOPER_ADMIN";

  let initialTenants: Array<{
    id: string;
    tenantCode: string;
    name: string;
    tenantType: string;
    status: string;
    officialEmail: string;
    officialPhone: string;
  }> = [];

  let initialPlans: Array<{
    id: string;
    code: string;
    name: string;
    monthlyPricePaise: number;
  }> = [];

  if (isDooper) {
    initialTenants = await db
      .select({
        id: tenants.id,
        tenantCode: tenants.tenantCode,
        name: tenants.name,
        tenantType: tenants.tenantType,
        status: tenants.status,
        officialEmail: tenants.officialEmail,
        officialPhone: tenants.officialPhone,
      })
      .from(tenants)
      .where(isNull(tenants.deletedAt))
      .orderBy(desc(tenants.createdAt));

    initialPlans = await db
      .select({
        id: plans.id,
        code: plans.code,
        name: plans.name,
        monthlyPricePaise: plans.monthlyPricePaise,
      })
      .from(plans)
      .where(isNull(plans.deletedAt));
  }

  return (
    <DooperClient
      isAuthenticated={isDooper}
      secretPath={expectedPath}
      initialTenants={initialTenants}
      initialPlans={initialPlans}
    />
  );
}
