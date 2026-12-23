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
  Building2,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUiPrefs } from "@/components/providers";

export interface CollegeSwitchOption {
  id: string;
  name: string;
  shortName: string;
  instituteCode: string;
}

export function AdminQuickSwitchBar({
  colleges = [],
}: {
  colleges?: CollegeSwitchOption[];
}) {
  const pathname = usePathname();
  const { selectedCollegeId, setSelectedCollegeId } = useUiPrefs();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [collegeMenuOpen, setCollegeMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const collegeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (collegeRef.current && !collegeRef.current.contains(e.target as Node)) {
        setCollegeMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close dropdowns on route change
  useEffect(() => {
    setDropdownOpen(false);
    setCollegeMenuOpen(false);
  }, [pathname]);

  const isFeeExpenseActive =
    pathname.startsWith("/admin/fees") ||
    pathname.startsWith("/admin/consultants") ||
    pathname.startsWith("/admin/expenses");

  const isStudentsActive = pathname.startsWith("/admin/students");
  const isMarksheetsActive = pathname.startsWith("/admin/marksheets");
  const isDashboardActive = pathname === "/admin";

  const activeCollege = colleges.find((c) => c.id === selectedCollegeId) ?? null;

  return (
    <div className="mb-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 shadow-sm flex flex-wrap items-center gap-2">
      <Link
        href="/admin"
        className={cn(
          "hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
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
          "hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
          isStudentsActive
            ? "bg-blue-600 text-white"
            : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60"
        )}
      >
        <Users className="h-3.5 w-3.5" />
        Student Information
      </Link>

      {/* Common Fee & Expenses Dropdown Button */}
      <div className="relative hidden lg:block" ref={dropdownRef}>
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
          "hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
          isMarksheetsActive
            ? "bg-purple-600 text-white"
            : "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/60"
        )}
      >
        <FileCheck className="h-3.5 w-3.5" />
        Marksheets
      </Link>

      {/* Select College Dropdown Button */}
      <div className="relative w-full lg:w-auto lg:ml-auto" ref={collegeRef}>
        <button
          type="button"
          onClick={() => setCollegeMenuOpen((o) => !o)}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors",
            activeCollege
              ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300"
              : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
          )}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span className="max-w-[180px] truncate">
            {activeCollege ? activeCollege.name : "Select College (All)"}
          </span>
          <ChevronDown
            className={cn("h-3.5 w-3.5 transition-transform", collegeMenuOpen && "rotate-180")}
          />
        </button>

        {collegeMenuOpen && (
          <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1.5 z-50 space-y-1 max-h-72 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                setSelectedCollegeId("");
                setCollegeMenuOpen(false);
              }}
              className={cn(
                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-left transition-colors",
                !selectedCollegeId
                  ? "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              )}
            >
              <span>All Colleges</span>
              {!selectedCollegeId && <Check className="h-3.5 w-3.5" />}
            </button>
            {colleges.map((c) => {
              const isSelected = selectedCollegeId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCollegeId(c.id);
                    setCollegeMenuOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors",
                    isSelected
                      ? "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate">{c.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{c.instituteCode}</div>
                  </div>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
