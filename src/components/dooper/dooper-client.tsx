"use client";

import React, { useState } from "react";
import { signIn, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Building2, RefreshCw, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface TenantRow {
  id: string;
  tenantCode: string;
  name: string;
  tenantType: string;
  status: string;
  officialEmail: string;
  officialPhone: string;
}

interface PlanRow {
  id: string;
  code: string;
  name: string;
  monthlyPricePaise: number;
}

export function DooperClient({
  isAuthenticated,
  secretPath,
  initialTenants,
  initialPlans,
}: {
  isAuthenticated: boolean;
  secretPath: string;
  initialTenants: TenantRow[];
  initialPlans: PlanRow[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [tenantsList, setTenantsList] = useState<TenantRow[]>(initialTenants);
  const [loading, setLoading] = useState(false);

  async function handleDooperLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await signIn("credentials", {
      identifier: email.trim(),
      password,
      portal: "DOOPER_INTERNAL",
      dooperSecretPath: secretPath,
      redirect: false,
    });
    setLoading(false);
    if (!res || res.error) {
      setError("Invalid credentials");
      return;
    }
    router.refresh();
  }

  async function updateTenantStatus(tenantId: string, status: string) {
    await fetch("/api/dooper/tenants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId, status }),
    });
    setTenantsList((prev) =>
      prev.map((t) => (t.id === tenantId ? { ...t, status } : t))
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-slate-900 border-slate-800 text-slate-100">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-400">
              <ShieldAlert className="h-5 w-5" />
              <span>Platform Console</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleDooperLogin} className="space-y-4">
              <div>
                <Label className="text-slate-300">Admin Email</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1 bg-slate-950 border-slate-700 text-white"
                />
              </div>
              <div>
                <Label className="text-slate-300">Password</Label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="mt-1 bg-slate-950 border-slate-700 text-white"
                />
              </div>
              {error && <p className="text-xs text-red-400">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Verifying..." : "Authenticate"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-6 w-6 text-amber-400" />
            <div>
              <h1 className="text-xl font-bold">Dooper Platform Control</h1>
              <p className="text-xs text-slate-400">
                Manage all University &amp; College Group tenants, plans, and security
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => router.refresh()}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => signOut({ callbackUrl: "/" })}
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </Button>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <Card className="bg-slate-900 border-slate-800 text-slate-100">
            <CardHeader>
              <CardTitle className="text-sm text-slate-400">Total Tenants</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{tenantsList.length}</CardContent>
          </Card>
          <Card className="bg-slate-900 border-slate-800 text-slate-100">
            <CardHeader>
              <CardTitle className="text-sm text-slate-400">Active Tenants</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-emerald-400">
              {tenantsList.filter((t) => t.status === "ACTIVE").length}
            </CardContent>
          </Card>
          <Card className="bg-slate-900 border-slate-800 text-slate-100">
            <CardHeader>
              <CardTitle className="text-sm text-slate-400">SaaS Plans</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{initialPlans.length}</CardContent>
          </Card>
        </div>

        <Card className="bg-slate-900 border-slate-800 text-slate-100">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" /> Customer Tenants
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-4">College ID</th>
                  <th className="py-2 pr-4">Organisation</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Contact</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {tenantsList.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3 pr-4 font-mono text-xs">{t.tenantCode}</td>
                    <td className="py-3 pr-4 font-medium">{t.name}</td>
                    <td className="py-3 pr-4 text-xs">{t.tenantType}</td>
                    <td className="py-3 pr-4 text-xs text-slate-400">
                      {t.officialEmail} &bull; {t.officialPhone}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          t.status === "ACTIVE"
                            ? "success"
                            : t.status === "SUSPENDED"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {t.status}
                      </Badge>
                    </td>
                    <td className="py-3 flex gap-2">
                      {t.status !== "ACTIVE" && (
                        <Button
                          size="sm"
                          onClick={() => updateTenantStatus(t.id, "ACTIVE")}
                        >
                          Activate
                        </Button>
                      )}
                      {t.status !== "SUSPENDED" && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => updateTenantStatus(t.id, "SUSPENDED")}
                        >
                          Suspend
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {tenantsList.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No tenants registered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
