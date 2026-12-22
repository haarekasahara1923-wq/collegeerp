"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Briefcase, IndianRupee, FileCheck, Copy, Bell, Wallet, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPaise } from "@/lib/utils";

interface TenantData {
  id: string;
  tenantCode: string;
  name: string;
  tenantType: string;
  status: string;
}

interface AnalyticsData {
  feeCollectionTillDatePaise: number;
  todaysFeeCollectionPaise: number;
  remainingFeeBalancePaise: number;
}

export default function AdminDashboardPage() {
  const [tenant, setTenant] = useState<TenantData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData>({
    feeCollectionTillDatePaise: 0,
    todaysFeeCollectionPaise: 0,
    remainingFeeBalancePaise: 0,
  });
  const [alerts, setAlerts] = useState<Array<{ id: string; title: string; body: string }>>([]);
  const [copied, setCopied] = useState(false);
  const [feeMenuOpen, setFeeMenuOpen] = useState(false);

  async function loadAll() {
    const [ovRes, anRes, alRes] = await Promise.all([
      fetch("/api/admin/overview"),
      fetch("/api/admin/dashboard-analytics"),
      fetch("/api/communications"),
    ]);
    if (ovRes.ok) {
      const ov = await ovRes.json();
      setTenant(ov.tenant);
    }
    if (anRes.ok) {
      setAnalytics(await anRes.json());
    }
    if (alRes.ok) {
      const al = await alRes.json();
      setAlerts((al.notifications ?? []).slice(0, 5));
    }
  }

  useEffect(() => {
    loadAll();
    const timer = setInterval(loadAll, 15000);
    return () => clearInterval(timer);
  }, []);

  if (!tenant) {
    return <div className="p-6 text-sm text-slate-500">Loading Super Admin Dashboard...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{tenant.name} — Super Admin Dashboard</h1>
        </div>
        <div className="flex items-center gap-2">
          <code className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-sm font-bold">
            {tenant.tenantCode}
          </code>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(tenant.tenantCode);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            <Copy className="h-4 w-4" /> {copied ? "Copied!" : "Copy ID"}
          </Button>
        </div>
      </div>

      {/* Quick Action Tabs */}
      <div className="grid sm:grid-cols-3 gap-4">
        {/* 1. Student Information */}
        <Link href="/admin/students" className="block group">
          <Card className="h-full border-slate-200 dark:border-slate-800 group-hover:border-blue-600 transition-colors">
            <CardHeader>
              <div className="h-10 w-10 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 flex items-center justify-center mb-2">
                <Users className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg">1. Student Information</CardTitle>
              <CardDescription>
                Search by College, Course, Caste, Consultant, Enrollment No. &amp; manage student records.
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>

        {/* 2. Common Fee & Expenses Tab (with dropdown for Fee Management, Consultants & Expenses) */}
        <div className="relative">
          <Card
            onClick={() => setFeeMenuOpen((o) => !o)}
            className="h-full border-slate-200 dark:border-slate-800 hover:border-emerald-600 transition-colors cursor-pointer"
          >
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center mb-2">
                  <IndianRupee className="h-5 w-5" />
                </div>
                <ChevronDown
                  className={`h-5 w-5 text-slate-400 transition-transform ${
                    feeMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </div>
              <CardTitle className="text-lg">2. Fee &amp; Expenses</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Till Date Collection:</span>
                <strong className="text-emerald-600">
                  {formatPaise(analytics.feeCollectionTillDatePaise)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Today&apos;s Collection:</span>
                <strong className="text-blue-600">
                  {formatPaise(analytics.todaysFeeCollectionPaise)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Remaining Balance:</span>
                <strong className="text-amber-600">
                  {formatPaise(analytics.remainingFeeBalancePaise)}
                </strong>
              </div>
              {feeMenuOpen && (
                <div
                  className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Link href="/admin/fees">
                    <Button size="sm" variant="outline" className="h-7 text-xs">
                      <IndianRupee className="h-3.5 w-3.5 text-emerald-600" /> Fee Management
                    </Button>
                  </Link>
                  <Link href="/admin/consultants">
                    <Button size="sm" variant="outline" className="h-7 text-xs">
                      <Briefcase className="h-3.5 w-3.5 text-indigo-600" /> Consultants
                    </Button>
                  </Link>
                  <Link href="/admin/expenses">
                    <Button size="sm" variant="outline" className="h-7 text-xs">
                      <Wallet className="h-3.5 w-3.5 text-rose-600" /> Expenses
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 3. Marksheets */}
        <Link href="/admin/marksheets" className="block group">
          <Card className="h-full border-slate-200 dark:border-slate-800 group-hover:border-purple-600 transition-colors">
            <CardHeader>
              <div className="h-10 w-10 rounded-lg bg-purple-50 dark:bg-purple-950 text-purple-600 flex items-center justify-center mb-2">
                <FileCheck className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg">3. Marksheets</CardTitle>
              <CardDescription>
                University marksheet receiving, PDF/JPEG upload &amp; delivery register.
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>

      {/* Real-Time Notifications */}
      {alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-blue-600" /> Real-Time Notifications
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {alerts.map((a) => (
              <div key={a.id} className="p-2.5 rounded border flex justify-between items-center">
                <div>
                  <div className="font-semibold">{a.title}</div>
                  <div className="text-slate-500">{a.body}</div>
                </div>
                <Link href="/admin/consultants">
                  <Button size="sm" variant="outline">Review</Button>
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
