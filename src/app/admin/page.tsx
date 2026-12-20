"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Copy, RefreshCw, CheckCircle2, Share2, ShieldCheck, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface TenantData {
  id: string;
  tenantCode: string;
  name: string;
  tenantType: string;
  status: string;
  signupPausedStaff: boolean;
  signupPausedStudent: boolean;
  signupPausedConsultant: boolean;
  autoApproveStaff: boolean;
  autoApproveStudent: boolean;
  autoApproveConsultant: boolean;
}

interface SettingsData {
  onboardingCompleted: boolean;
  onboardingStep: number;
}

export default function AdminDashboardPage() {
  const [tenant, setTenant] = useState<TenantData | null>(null);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [qrUrl, setQrUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [alerts, setAlerts] = useState<Array<{ id: string; title: string; body: string }>>([]);

  async function loadAlerts() {
    const res = await fetch("/api/communications");
    if (res.ok) {
      const d = await res.json();
      setAlerts((d.notifications ?? []).slice(0, 5));
    }
  }

  async function load() {
    const res = await fetch("/api/admin/overview");
    if (!res.ok) return;
    const data = await res.json();
    setTenant(data.tenant);
    setSettings(data.settings);
    if (data.tenant?.tenantCode) {
      const signupUrl = `${window.location.origin}/signup?c=${data.tenant.tenantCode}`;
      const qr = await QRCode.toDataURL(signupUrl, { width: 160, margin: 1 });
      setQrUrl(qr);
    }
  }

  useEffect(() => {
    load();
    loadAlerts();
    const timer = setInterval(loadAlerts, 15000);
    return () => clearInterval(timer);
  }, []);

  async function toggleFlag(field: keyof TenantData, value: boolean) {
    if (!tenant) return;
    await fetch("/api/admin/overview", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TOGGLE_SIGNUPS", [field]: value }),
    });
    setTenant({ ...tenant, [field]: value });
  }

  async function regenerateId() {
    if (!confirm("Regenerate College ID? Existing users are unaffected, but old invite links will stop working.")) {
      return;
    }
    const res = await fetch("/api/admin/overview", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REGENERATE_COLLEGE_ID" }),
    });
    if (res.ok) {
      await load();
    }
  }

  async function completeOnboarding() {
    await fetch("/api/admin/overview", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "COMPLETE_ONBOARDING" }),
    });
    await load();
  }

  if (!tenant) {
    return <div className="p-6 text-sm text-slate-500">Loading Super Admin workspace...</div>;
  }

  const inviteLink =
    typeof window !== "undefined" ? `${window.location.origin}/signup?c=${tenant.tenantCode}` : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{tenant.name}</h1>
          <p className="text-sm text-slate-500">
            {tenant.tenantType === "UNIVERSITY" ? "University Tenant" : "College Group Tenant"} &bull;{" "}
            <Badge variant={tenant.status === "ACTIVE" ? "success" : "warning"}>{tenant.status}</Badge>
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/users">
            <Button variant="outline">Pending Approvals</Button>
          </Link>
          <Link href="/admin/institutes">
            <Button>Manage Institutes</Button>
          </Link>
        </div>
      </div>

      {/* Onboarding Checklist */}
      {settings && !settings.onboardingCompleted && (
        <Card className="border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
              <ShieldCheck className="h-5 w-5" /> Go-Live Onboarding Checklist
            </CardTitle>
            <CardDescription>
              Complete your initial setup: Institutes, Academic Year &amp; Programs, Fee Heads, Staff Roles, and Razorpay Linked Account.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Link href="/admin/institutes"><Badge>1. Institutes</Badge></Link>
              <Link href="/admin/roles"><Badge>2. Staff Roles</Badge></Link>
              <Link href="/admin/settings"><Badge>3. Settings &amp; Razorpay</Badge></Link>
              <Link href="/admin/academics"><Badge>4. Programs &amp; Courses</Badge></Link>
            </div>
            <Button size="sm" onClick={completeOnboarding}>
              <CheckCircle2 className="h-4 w-4" /> Mark Onboarding Complete
            </Button>
          </CardContent>
        </Card>
      )}

      {/* College ID & Invite Broadcast Card */}
      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>College ID &amp; Invite Broadcast</CardTitle>
            <CardDescription>
              Staff, Students/Parents, and Consultants require this College ID to register under your institution.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <code className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xl font-bold tracking-wider">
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const text = `Join ${tenant.name} on CollegeOS! Use College ID: ${tenant.tenantCode} or sign up at ${inviteLink}`;
                  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
                }}
              >
                <Share2 className="h-4 w-4" /> Share WhatsApp
              </Button>
              <Button variant="ghost" size="sm" onClick={regenerateId}>
                <RefreshCw className="h-4 w-4" /> Regenerate ID
              </Button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-sm">Staff Sign-ups</div>
                <label className="flex items-center justify-between text-xs">
                  <span>Pause sign-ups</span>
                  <input
                    type="checkbox"
                    checked={tenant.signupPausedStaff}
                    onChange={(e) => toggleFlag("signupPausedStaff", e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between text-xs">
                  <span>Auto-approve</span>
                  <input
                    type="checkbox"
                    checked={tenant.autoApproveStaff}
                    onChange={(e) => toggleFlag("autoApproveStaff", e.target.checked)}
                  />
                </label>
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-sm">Student / Parent</div>
                <label className="flex items-center justify-between text-xs">
                  <span>Pause sign-ups</span>
                  <input
                    type="checkbox"
                    checked={tenant.signupPausedStudent}
                    onChange={(e) => toggleFlag("signupPausedStudent", e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between text-xs">
                  <span>Auto-approve</span>
                  <input
                    type="checkbox"
                    checked={tenant.autoApproveStudent}
                    onChange={(e) => toggleFlag("autoApproveStudent", e.target.checked)}
                  />
                </label>
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-sm">Consultants</div>
                <label className="flex items-center justify-between text-xs">
                  <span>Pause sign-ups</span>
                  <input
                    type="checkbox"
                    checked={tenant.signupPausedConsultant}
                    onChange={(e) => toggleFlag("signupPausedConsultant", e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between text-xs">
                  <span>Auto-approve</span>
                  <input
                    type="checkbox"
                    checked={tenant.autoApproveConsultant}
                    onChange={(e) => toggleFlag("autoApproveConsultant", e.target.checked)}
                  />
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Registration QR Code</CardTitle>
            <CardDescription>Print on notice boards &amp; admission desks</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3">
            {qrUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrUrl} alt="College Sign-up QR" className="rounded-lg border p-2 bg-white" />
            )}
            <p className="text-xs text-slate-500 text-center break-all">{inviteLink}</p>
          </CardContent>
        </Card>
      </div>

      {/* Real-Time Super Admin Alerts (e.g. New Consultant Registrations) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-blue-600" /> Real-Time Notifications &amp; Approvals Feed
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
          {alerts.length === 0 && (
            <p className="text-slate-500">No new notifications.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
