import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  rolePermissions,
  tenants,
  userRoles,
  users,
} from "@/db/schema";
import { env } from "@/lib/env";
import { writeAuditLog } from "@/lib/audit";
import { normalizeCollegeId } from "@/lib/college-id";
import { checkRateLimit } from "@/lib/rate-limit";
import type { PermissionGrant, RbacAction, RbacResource } from "@/lib/rbac";

declare module "next-auth" {
  interface User {
    id?: string;
    tenantId: string | null;
    accountType: string;
    fullName: string;
    instituteIds: string[];
    permissions: PermissionGrant[];
    mustChangePassword: boolean;
    impersonatedBy?: string | null;
  }

  interface Session {
    user: {
      id: string;
      tenantId: string | null;
      accountType: string;
      fullName: string;
      instituteIds: string[];
      permissions: PermissionGrant[];
      mustChangePassword: boolean;
      impersonatedBy?: string | null;
    } & DefaultSession["user"];
  }
}

const credentialsSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(1),
  collegeId: z.string().optional(),
  portal: z.enum(["SUPER_ADMIN", "STAFF", "STUDENT", "CONSULTANT", "DOOPER_INTERNAL"]).optional(),
  dooperSecretPath: z.string().optional(),
});

const LOCKOUT_MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8 hours
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        identifier: { label: "Email or Mobile", type: "text" },
        password: { label: "Password", type: "password" },
        collegeId: { label: "College ID", type: "text" },
        portal: { label: "Portal", type: "text" },
        dooperSecretPath: { label: "Path", type: "text" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const { identifier, password, collegeId, portal, dooperSecretPath } = parsed.data;
        const normalizedId = identifier.trim().toLowerCase();

        const rl = checkRateLimit(`login:${normalizedId}`, 20, 15 * 60 * 1000);
        if (!rl.allowed) return null;

        // Hidden Dooper Admin login path ONLY
        if (portal === "DOOPER_INTERNAL") {
          if (!dooperSecretPath || dooperSecretPath !== env.DOOPER_ADMIN_PATH) {
            return null;
          }

          const [dooperUser] = await db
            .select()
            .from(users)
            .where(
              and(
                eq(users.accountType, "DOOPER_ADMIN"),
                eq(users.email, normalizedId),
                isNull(users.deletedAt)
              )
            )
            .limit(1);

          if (!dooperUser || dooperUser.status !== "ACTIVE") {
            return null;
          }

          if (dooperUser.lockedUntil && dooperUser.lockedUntil > new Date()) {
            return null;
          }

          const valid = await bcrypt.compare(password, dooperUser.passwordHash);
          if (!valid) {
            const nextAttempts = dooperUser.failedLoginAttempts + 1;
            await db
              .update(users)
              .set({
                failedLoginAttempts: nextAttempts,
                lockedUntil:
                  nextAttempts >= LOCKOUT_MAX_ATTEMPTS
                    ? new Date(Date.now() + LOCKOUT_DURATION_MS)
                    : null,
              })
              .where(eq(users.id, dooperUser.id));
            return null;
          }

          await db
            .update(users)
            .set({
              failedLoginAttempts: 0,
              lockedUntil: null,
              lastLoginAt: new Date(),
            })
            .where(eq(users.id, dooperUser.id));

          await writeAuditLog({
            actorUserId: dooperUser.id,
            actorAccountType: "DOOPER_ADMIN",
            action: "DOOPER_LOGIN",
            entityType: "user",
            entityId: dooperUser.id,
          });

          return {
            id: dooperUser.id,
            email: dooperUser.email ?? undefined,
            name: dooperUser.fullName,
            tenantId: null,
            accountType: "DOOPER_ADMIN",
            fullName: dooperUser.fullName,
            instituteIds: [],
            permissions: [],
            mustChangePassword: false,
          };
        }

        // Public Login: resolve tenant if collegeId provided
        let resolvedTenantId: string | null = null;
        if (collegeId && collegeId.trim()) {
          const code = normalizeCollegeId(collegeId);
          const [tenant] = await db
            .select()
            .from(tenants)
            .where(and(eq(tenants.tenantCode, code), isNull(tenants.deletedAt)))
            .limit(1);
          if (!tenant || tenant.status === "SUSPENDED" || tenant.status === "CANCELLED") {
            return null;
          }
          resolvedTenantId = tenant.id;
        }

        // Non-SuperAdmin portals MUST have a resolved tenant via College ID
        if (portal !== "SUPER_ADMIN" && !resolvedTenantId) {
          return null;
        }

        const whereClause = resolvedTenantId
          ? and(
              eq(users.tenantId, resolvedTenantId),
              or(eq(users.email, normalizedId), eq(users.mobile, identifier.trim())),
              isNull(users.deletedAt)
            )
          : and(
              eq(users.accountType, "SUPER_ADMIN"),
              or(eq(users.email, normalizedId), eq(users.mobile, identifier.trim())),
              isNull(users.deletedAt)
            );

        const [user] = await db.select().from(users).where(whereClause).limit(1);

        // Refuse DOOPER_ADMIN on public login with identical generic failure
        if (!user || user.accountType === "DOOPER_ADMIN") {
          return null;
        }

        // Portal matching check
        if (portal === "SUPER_ADMIN" && user.accountType !== "SUPER_ADMIN") return null;
        if (portal === "STAFF" && user.accountType !== "STAFF") return null;
        if (
          portal === "STUDENT" &&
          user.accountType !== "STUDENT" &&
          user.accountType !== "GUARDIAN"
        ) {
          return null;
        }
        if (portal === "CONSULTANT" && user.accountType !== "CONSULTANT") return null;

        if (user.status !== "ACTIVE") {
          return null;
        }

        if (user.lockedUntil && user.lockedUntil > new Date()) {
          return null;
        }

        const passwordValid = await bcrypt.compare(password, user.passwordHash);
        if (!passwordValid) {
          const nextAttempts = user.failedLoginAttempts + 1;
          await db
            .update(users)
            .set({
              failedLoginAttempts: nextAttempts,
              lockedUntil:
                nextAttempts >= LOCKOUT_MAX_ATTEMPTS
                  ? new Date(Date.now() + LOCKOUT_DURATION_MS)
                  : null,
            })
            .where(eq(users.id, user.id));
          return null;
        }

        await db
          .update(users)
          .set({
            failedLoginAttempts: 0,
            lockedUntil: null,
            lastLoginAt: new Date(),
          })
          .where(eq(users.id, user.id));

        // Load roles & permissions for Staff
        let instituteIds: string[] = user.defaultInstituteId ? [user.defaultInstituteId] : [];
        const permissions: PermissionGrant[] = [];

        if (user.tenantId && user.accountType === "STAFF") {
          const assignedRoles = await db
            .select({
              roleId: userRoles.roleId,
              instituteId: userRoles.instituteId,
            })
            .from(userRoles)
            .where(and(eq(userRoles.userId, user.id), isNull(userRoles.deletedAt)));

          const instSet = new Set<string>(instituteIds);
          for (const ar of assignedRoles) {
            if (ar.instituteId) instSet.add(ar.instituteId);
            const perms = await db
              .select({
                resource: rolePermissions.resource,
                action: rolePermissions.action,
              })
              .from(rolePermissions)
              .where(
                and(
                  eq(rolePermissions.roleId, ar.roleId),
                  isNull(rolePermissions.deletedAt)
                )
              );

            for (const p of perms) {
              permissions.push({
                resource: p.resource as RbacResource,
                action: p.action as RbacAction,
                instituteId: ar.instituteId,
              });
            }
          }
          instituteIds = Array.from(instSet);
        }

        await writeAuditLog({
          tenantId: user.tenantId,
          actorUserId: user.id,
          actorAccountType: user.accountType,
          action: "USER_LOGIN",
          entityType: "user",
          entityId: user.id,
        });

        return {
          id: user.id,
          email: user.email ?? undefined,
          name: user.fullName,
          tenantId: user.tenantId,
          accountType: user.accountType,
          fullName: user.fullName,
          instituteIds,
          permissions,
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.tenantId = user.tenantId;
        token.accountType = user.accountType;
        token.fullName = user.fullName;
        token.instituteIds = user.instituteIds;
        token.permissions = user.permissions;
        token.mustChangePassword = user.mustChangePassword;
        token.impersonatedBy = user.impersonatedBy ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.userId as string) ?? "";
        session.user.tenantId = (token.tenantId as string | null) ?? null;
        session.user.accountType = (token.accountType as string) ?? "";
        session.user.fullName = (token.fullName as string) ?? "";
        session.user.instituteIds = (token.instituteIds as string[]) ?? [];
        session.user.permissions = (token.permissions as PermissionGrant[]) ?? [];
        session.user.mustChangePassword = Boolean(token.mustChangePassword);
        session.user.impersonatedBy = (token.impersonatedBy as string | null) ?? null;
      }
      return session;
    },
  },
  secret: env.AUTH_SECRET,
});
