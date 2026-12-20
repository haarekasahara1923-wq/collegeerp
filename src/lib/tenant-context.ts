import { auth } from "@/lib/auth";
import {
  hasPermission,
  type PermissionGrant,
  type RbacAction,
  type RbacResource,
} from "@/lib/rbac";

export interface TenantSession {
  userId: string;
  tenantId: string;
  accountType: string;
  fullName: string;
  instituteIds: string[];
  permissions: PermissionGrant[];
  mustChangePassword: boolean;
  impersonatedBy?: string | null;
}

export async function requireTenantSession(): Promise<TenantSession> {
  const session = await auth();
  if (!session?.user?.id || !session.user.tenantId) {
    throw new Error("UNAUTHORIZED");
  }
  return {
    userId: session.user.id,
    tenantId: session.user.tenantId,
    accountType: session.user.accountType,
    fullName: session.user.fullName,
    instituteIds: session.user.instituteIds ?? [],
    permissions: session.user.permissions ?? [],
    mustChangePassword: session.user.mustChangePassword ?? false,
    impersonatedBy: session.user.impersonatedBy ?? null,
  };
}

export async function requireDooperSession() {
  const session = await auth();
  if (!session?.user?.id || session.user.accountType !== "DOOPER_ADMIN") {
    throw new Error("UNAUTHORIZED_DOOPER");
  }
  return session.user;
}

export async function requirePermission(
  resource: RbacResource,
  action: RbacAction,
  instituteId?: string | null
): Promise<TenantSession> {
  const ctx = await requireTenantSession();
  const allowed = hasPermission(
    ctx.accountType,
    ctx.permissions,
    resource,
    action,
    instituteId
  );
  if (!allowed) {
    throw new Error("FORBIDDEN_PERMISSION");
  }
  return ctx;
}
