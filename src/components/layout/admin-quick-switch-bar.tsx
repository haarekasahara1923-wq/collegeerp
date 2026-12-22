"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Users,
  IndianRupee,
  FileCheck,
  ChevronDown,
  Briefcase,
  Wallet,
  LayoutDashboard,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function AdminQuickSwitchBar() {
  const pathname = usePathname();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close dropdown on route change
  useEffect(() => {
    setDropdownOpen(false);
  }, [pathname]);

  const isFeeExpenseActive =
    pathname.startsWith("/admin/fees") ||
    pathname.startsWith("/admin/consultants") ||
    pathname.startsWith("/admin/expenses");

  const isStudentsActive = pathname.startsWith("/admin/students");
  const isMarksheetsActive = pathname.startsWith("/admin/marksheets");
  const isDashboardActive = pathname === "/admin";

  return (
    <div className="mb-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 shadow-sm flex flex-wrap items-center gap-2">
      <Link
        href="/admin"
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
          isDashboardActive
            ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
        )}
      >
        <LayoutDashboard className="h-3.5 w-3.5" />
        Dashboard
      </Link>

      <Link
        href="/admin/students"
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
          isStudentsActive
            ? "bg-blue-600 text-white"
            : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60"
        )}
      >
        <Users className="h-3.5 w-3.5" />
        Student Information
      </Link>

      {/* Common Fee & Expenses Dropdown Button */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setDropdownOpen((o) => !o)}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
            isFeeExpenseActive
              ? "bg-emerald-600 text-white"
              : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
          )}
        >
          <IndianRupee className="h-3.5 w-3.5" />
          Fee &amp; Expenses
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition-transform", dropdownOpen && "rotate-180")}
          />
        </button>

        {dropdownOpen && (
          <div className="absolute left-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1.5 z-50 space-y-1">
            <Link
              href="/admin/fees"
              onClick={() => setDropdownOpen(false)}
              className={cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors",
                pathname.startsWith("/admin/fees")
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              )}
            >
              <IndianRupee className="h-4 w-4 text-emerald-600" />
              Fee Management
            </Link>
            <Link
              href="/admin/consultants"
              onClick={() => setDropdownOpen(false)}
              className={cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors",
                pathname.startsWith("/admin/consultants")
                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              )}
            >
              <Briefcase className="h-4 w-4 text-indigo-600" />
              Consultants
            </Link>
            <Link
              href="/admin/expenses"
              onClick={() => setDropdownOpen(false)}
              className={cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors",
                pathname.startsWith("/admin/expenses")
                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              )}
            >
              <Wallet className="h-4 w-4 text-rose-600" />
              Expenses
            </Link>
          </div>
        )}
      </div>

      <Link
        href="/admin/marksheets"
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
          isMarksheetsActive
            ? "bg-purple-600 text-white"
            : "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/60"
        )}
      >
        <FileCheck className="h-3.5 w-3.5" />
        Marksheets
      </Link>
    </div>
  );
}
