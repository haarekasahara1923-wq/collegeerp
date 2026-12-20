# CollegeOS — Multi-Tenant Higher-Education ERP

Production-ready SaaS ERP for Indian **Universities** and **College Groups**, compliant with **NEP 2020, CBCS, AISHE, and NAAC/NIRF**.

## 5-Portal Architecture
1. **Dooper Admin** (Hidden route `DOOPER_ADMIN_PATH`, singleton DB constraint, CLI-seeded)
2. **Super Admin** (University / College Group Owner — 2-step registration, unique `CLG-XXXXXXXX` College ID)
3. **Staff Portal** (Dynamic role/permission matrix: Principal, HOD, Faculty, Accountant, Exam Cell, etc.)
4. **Student / Parent Portal** (Student & Guardian modes)
5. **Consultant Portal** (Admission partners, leads, commission ledger, TDS 194H statements)

## Quickstart
```bash
cp .env.example .env
npm install
npm run db:push
npm run dooper:seed
npm run db:seed
npm run dev
```

## Verification Commands
```bash
npm run type-check
npm run lint
npm test
npm run build
```
