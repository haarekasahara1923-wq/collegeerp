# CollegeOS Architecture

- **Multi-Tenancy**: Shared Neon PostgreSQL database & shared Drizzle schema. Every tenant-owned table has `tenant_id`, `created_at`, `updated_at`, `deleted_at`, and `created_by`.
- **Server-Side Isolation**: All API routes authenticate via NextAuth v5 JWT sessions (`requireTenantSession` / `requirePermission`) and never trust client-supplied `tenant_id`.
- **Simple Auth**: User ID (email or 10-digit Indian mobile) + Password only (bcrypt + 5-attempt 15-minute lockout). No OTP, no 2FA, no CAPTCHA.
- **Immutable Ledgers**: Fee payments, General Ledger vouchers, and Consultant Commission Ledger entries are append-only (`bigint` integer paise).
- **Hidden Platform Owner**: `DOOPER_ADMIN` is enforced as a singleton via a PostgreSQL partial unique index and is unreachable from `/login`, `/signup`, or any public route.
