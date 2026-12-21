import Link from "next/link";
import { GraduationCap, ShieldCheck, Building2, Users, BookOpen } from "lucide-react";
import { ThemeLangToggle } from "@/components/ui/theme-lang-toggle";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900 text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold text-lg">
            <div className="h-9 w-9 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span>CollegeOS</span>
          </div>
          <div className="flex items-center gap-3">
            <ThemeLangToggle />
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 text-sm font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700"
            >
              Register College / Sign Up
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="max-w-3xl space-y-6">
          <span className="inline-flex items-center rounded-full bg-blue-50 dark:bg-blue-950 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            NEP 2020 &bull; CBCS &bull; AISHE &bull; NAAC / NIRF Ready
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Higher-Education ERP for Universities &amp; College Groups
          </h1>
          <p className="text-lg text-slate-600 dark:text-slate-400">
            One multi-tenant platform for admissions, consultant commissions, NEP/CBCS academics,
            examinations &amp; SGPA/CGPA results, Razorpay fee collection, Indian statutory
            payroll, and campus operations.
          </p>
          <div className="flex flex-wrap gap-4 pt-2">
            <Link
              href="/signup"
              className="px-6 py-3 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-sm"
            >
              Register Your University / College Group
            </Link>
            <Link
              href="/login"
              className="px-6 py-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Portal Login
            </Link>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-16">
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <Building2 className="h-6 w-6 text-blue-600" />
            <h2 className="font-semibold">University &amp; College Groups</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Manage constituent schools or 6+ affiliated colleges with strict tenant isolation.
            </p>
          </div>
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <BookOpen className="h-6 w-6 text-blue-600" />
            <h2 className="font-semibold">NEP 2020 &amp; CBCS Exams</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Credit ledgers, ABC IDs, SGPA/CGPA processing, and QR-verified marksheets.
            </p>
          </div>
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <Users className="h-6 w-6 text-blue-600" />
            <h2 className="font-semibold">Consultant Commission Engine</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Slab rules, first-installment accrual, clawbacks, TDS 194H, and double-entry ledger.
            </p>
          </div>
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <ShieldCheck className="h-6 w-6 text-blue-600" />
            <h2 className="font-semibold">Razorpay &amp; Statutory Payroll</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Automated fee ledgers, Razorpay Route settlements, and PF/ESI/PT/TDS payroll.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
