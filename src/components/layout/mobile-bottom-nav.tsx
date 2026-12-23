"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  IndianRupee,
  FileCheck,
  Briefcase,
  Wallet,
  ChevronUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/components/layout/portal-shell";

export function MobileBottomNav({
  userRole,
  navItems,
}: {
  userRole: string;
  navItems: NavItem[];
}) {
  const pathname = usePathname();
  const [feeSheetOpen, setFeeSheetOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFeeSheetOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
        setFeeSheetOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const isSuperAdmin = userRole === "SUPER ADMIN" || pathname.startsWith("/admin");

  if (!isSuperAdmin) {
    const quickItems = navItems.slice(0, 4);
    if (quickItems.length === 0) return null;
    return (
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-4 gap-1">
          {quickItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center py-1 px-1 rounded-xl text-[10px] font-semibold transition-colors",
                  active
                    ? "text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/50"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                <LayoutDashboard className="h-4 w-4 mb-0.5" />
                <span className="truncate max-w-full">{item.label.split(" ")[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  const isDashboard = pathname === "/admin";
  const isStudents = pathname.startsWith("/admin/students");
  const isFeeExpense =
    pathname.startsWith("/admin/fees") ||
    pathname.startsWith("/admin/consultants") ||
    pathname.startsWith("/admin/expenses");
  const isMarksheets = pathname.startsWith("/admin/marksheets");

  return (
    <div ref={sheetRef} className="lg:hidden fixed bottom-0 inset-x-0 z-40">
      {/* Upward Pop-up Sheet for Fee & Expenses */}
      {feeSheetOpen && (
        <div className="mx-3 mb-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-2 grid grid-cols-3 gap-2">
          <Link
            href="/admin/fees"
            onClick={() => setFeeSheetOpen(false)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl text-[11px] font-semibold transition-colors",
              pathname.startsWith("/admin/fees")
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            )}
          >
            <IndianRupee className="h-4 w-4 text-emerald-600" />
            <span>Fee Mgmt</span>
          </Link>
          <Link
            href="/admin/consultants"
            onClick={() => setFeeSheetOpen(false)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl text-[11px] font-semibold transition-colors",
              pathname.startsWith("/admin/consultants")
                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            )}
          >
            <Briefcase className="h-4 w-4 text-indigo-600" />
            <span>Consultants</span>
          </Link>
          <Link
            href="/admin/expenses"
            onClick={() => setFeeSheetOpen(false)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl text-[11px] font-semibold transition-colors",
              pathname.startsWith("/admin/expenses")
                ? "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            )}
          >
            <Wallet className="h-4 w-4 text-rose-600" />
            <span>Expenses</span>
          </Link>
        </div>
      )}

      {/* Sticky Android-Style Bottom Navigation Bar */}
      <nav className="border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-2 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
        <div className="grid grid-cols-4 gap-1">
          <Link
            href="/admin"
            className={cn(
              "flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors",
              isDashboard
                ? "text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800"
                : "text-slate-500 dark:text-slate-400"
            )}
          >
            <LayoutDashboard className="h-4 w-4 mb-0.5" />
            <span>Dashboard</span>
          </Link>

          <Link
            href="/admin/students"
            className={cn(
              "flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors",
              isStudents
                ? "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60"
                : "text-slate-500 dark:text-slate-400"
            )}
          >
            <Users className="h-4 w-4 mb-0.5" />
            <span>Students</span>
          </Link>

          <button
            type="button"
            onClick={() => setFeeSheetOpen((o) => !o)}
            className={cn(
              "flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors",
              isFeeExpense || feeSheetOpen
                ? "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60"
                : "text-slate-500 dark:text-slate-400"
            )}
          >
            <span className="flex items-center gap-0.5 mb-0.5">
              <IndianRupee className="h-4 w-4" />
              <ChevronUp
                className={cn("h-3 w-3 transition-transform", feeSheetOpen && "rotate-180")}
              />
            </span>
            <span>Fee &amp; Exp.</span>
          </button>

          <Link
            href="/admin/marksheets"
            className={cn(
              "flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors",
              isMarksheets
                ? "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60"
                : "text-slate-500 dark:text-slate-400"
            )}
          >
            <FileCheck className="h-4 w-4 mb-0.5" />
            <span>Marksheets</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
