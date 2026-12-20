# CollegeOS — Entity Relationship Diagram (ERD) Summary

All tenant-owned tables include `tenant_id` (UUID, indexed), `created_at`, `updated_at`, `deleted_at` (soft-delete), and `created_by`.
All monetary values are stored as integer **paise** (`bigint`). All ledgers (fee, commission, GL) are **append-only**.

## Core & Multi-Tenancy (Phase 0–1)
- `plans` — SaaS subscription plans (monthly/annual/per-student paise, limits, enabled modules).
- `tenants` — Customer organisations (`UNIVERSITY` or `COLLEGE_GROUP`), unique non-sequential `tenant_code` (`CLG-XXXXXXXX`), slug, custom domain, signup/auto-approve flags.
- `tenant_settings` — Per-tenant academic year start, grading scale, number formats, Razorpay linked account, statutory config (TDS 194H, PF, ESI), DPDP consent.
- `subscriptions` — Active tenant subscriptions, Razorpay subscription IDs, GST invoices.
- `institutes` — Constituent schools/campuses/colleges with `institute_code` (`CLG-XXXXXXXX-01`), AISHE/NAAC/affiliation metadata.
- `users` — Unified user table (`DOOPER_ADMIN` with partial unique index enforcing max 1 row, `SUPER_ADMIN`, `STAFF`, `STUDENT`, `GUARDIAN`, `CONSULTANT`), User ID = email or mobile + bcrypt password hash + lockout fields.
- `roles`, `role_permissions`, `user_roles` — Granular RBAC matrix (`resource × action × institute_id`).
- `draft_registrations`, `approval_requests`, `password_reset_requests`, `audit_logs`, `notifications`.

## Academics & SIS (Phase 2)
- `academic_years`, `departments`, `programs`, `program_versions`, `semesters`, `courses`, `program_courses`, `sections`
- `academic_calendar_events`, `timetables`, `timetable_slots`, `lesson_plans`
- `students`, `guardians`, `student_guardians`, `student_documents`, `student_certificates`, `student_lifecycle_logs`

## Admissions & Consultant Commission (Phase 3)
- `consultants`, `consultant_institutes`, `leads`, `applications`, `application_documents`, `seat_matrix`, `merit_lists`, `merit_list_entries`, `admissions`
- `commission_plans`, `commission_plan_versions`, `commission_slabs`, `commission_ledger_entries` (append-only), `commission_payout_batches`, `commission_payouts`, `consultant_tds_records`

## Fees, Razorpay & Accounting (Phase 4)
- `fee_heads`, `fee_structures`, `fee_structure_lines`, `fee_demands`, `fee_demand_lines`, `fee_payments`, `fee_receipts`, `concessions`, `refunds`, `govt_scholarships`
- `razorpay_orders`, `razorpay_events`, `razorpay_linked_accounts`
- `accounts`, `vouchers`, `voucher_lines`, `bank_statements`, `tds_entries`

## Attendance, LMS & Examinations (Phase 5)
- `attendance_records`, `faculty_attendance`, `assignments`, `submissions`, `quizzes`, `quiz_attempts`, `notices`
- `exams`, `exam_schedules`, `exam_forms`, `marks`, `grade_scales`, `results`, `result_snapshots`, `transcripts`

## HR, Payroll & Campus Ops (Phase 6)
- `employees`, `salary_structures`, `payroll_runs`, `payslips`, `leaves`
- `hostels`, `rooms`, `allotments`, `vehicles`, `routes`, `library_items`, `library_transactions`, `inventory_items`, `placements`, `alumni`, `grievances`

## Accreditation & Compliance (Phase 7)
- `naac_documents`, `iqac_records`, `nirf_submissions`, `aishe_submissions`, `notification_templates`
