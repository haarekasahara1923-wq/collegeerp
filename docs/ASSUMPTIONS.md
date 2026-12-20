# CollegeOS — Architectural & Domain Assumptions

1. **Authentication Simplicity**: Per specification, authentication across all 5 portals is strictly **User ID (email OR 10-digit Indian mobile) + Password** with no OTP, no 2FA/TOTP, and no CAPTCHA. Brute-force protection uses bcrypt, sliding-window rate limits, and 15-minute lockouts after 5 failed attempts.
2. **Hidden Dooper Admin**: The platform owner (`DOOPER_ADMIN`) is provisioned exclusively via `npm run dooper:seed` (`src/db/seed-dooper.ts`) and enforced as a singleton via a PostgreSQL partial unique index. The `/login` and `/signup` pages never expose Dooper Admin.
3. **Money & Precision**: All monetary amounts (fees, commissions, TDS, payroll, GL) are stored in integer **paise** (`bigint`) to eliminate floating-point rounding errors.
4. **Statutory Defaults (Admin-Editable)**: Default Indian statutory values stored in `tenant_settings.statutory_config` are:
   - TDS u/s 194H: 5% (500 bps) above ₹15,000/FY threshold
   - EPF: 12% employee + 12% employer on ₹15,000 wage ceiling
   - ESI: 0.75% employee + 3.25% employer up to ₹21,000 gross
   - Professional Tax: state-configurable slabs
5. **Grading Scale**: Default 10-point UGC/CBCS grading scale (`O=10`, `A+=9`, `A=8`, `B+=7`, `B=6`, `C=5`, `P=4`, `F=0`, `Ab=0`), configurable per tenant/program.
6. **NEP 2020 Multiple Entry/Exit**: Supported via `program_versions` exit credit thresholds (Year 1 Certificate, Year 2 Diploma, Year 3 Degree, Year 4 Honours/Research) and `abc_id` (Academic Bank of Credits) on student profiles.
