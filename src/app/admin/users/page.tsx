"use client";

import React, { useEffect, useState } from "react";
import { Check, X, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ApprovalRow {
  id: string;
  userId: string;
  accountType: string;
  status: string;
  submittedData: Record<string, string>;
}

interface ResetRow {
  id: string;
  identifier: string;
  status: string;
}

interface MemberRow {
  id: string;
  fullName: string;
  accountType: string;
  status: string;
  email: string | null;
  mobile: string | null;
}

interface RoleRow {
  id: string;
  name: string;
}

export default function UsersAndApprovalsPage() {
  const [approvals, setApprovals] = useState<ApprovalRow[]>([]);
  const [resets, setResets] = useState<ResetRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [selectedRoleMap, setSelectedRoleMap] = useState<Record<string, string>>({});
  const [tempPasswords, setTempPasswords] = useState<Record<string, string>>({});

  async function load() {
    const [appRes, roleRes] = await Promise.all([
      fetch("/api/admin/approvals"),
      fetch("/api/admin/roles"),
    ]);
    if (appRes.ok) {
      const data = await appRes.json();
      setApprovals(data.approvals ?? []);
      setResets(data.resets ?? []);
      setMembers(data.members ?? []);
    }
    if (roleRes.ok) {
      const rData = await roleRes.json();
      setRoles(rData.roles ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleApproval(requestId: string, decision: "APPROVED" | "REJECTED") {
    await fetch("/api/admin/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "APPROVAL",
        requestId,
        decision,
        roleId: selectedRoleMap[requestId],
      }),
    });
    await load();
  }

  async function handlePasswordReset(resetRequestId: string) {
    const temp = tempPasswords[resetRequestId];
    if (!temp || temp.length < 8) {
      alert("Temporary password must be at least 8 characters.");
      return;
    }
    await fetch("/api/admin/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "PASSWORD_RESET",
        resetRequestId,
        temporaryPassword: temp,
      }),
    });
    await load();
  }

  const pendingApprovals = approvals.filter((a) => a.status === "PENDING");
  const pendingResets = resets.filter((r) => r.status === "PENDING");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Users, Approvals &amp; Password Resets</h1>
        <p className="text-sm text-slate-500">
          Approve pending sign-ups, assign Staff roles, and issue temporary passwords.
        </p>
      </div>

      {/* Pending Approvals */}
      <Card>
        <CardHeader>
          <CardTitle>Pending Registration Approvals ({pendingApprovals.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {pendingApprovals.length === 0 && (
            <p className="text-sm text-slate-500">No pending approvals.</p>
          )}
          {pendingApprovals.map((req) => (
            <div
              key={req.id}
              className="p-4 rounded-lg border flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <div className="font-semibold">
                  {req.submittedData.fullName}{" "}
                  <Badge>{req.accountType}</Badge>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {req.submittedData.instituteName} &bull;{" "}
                  {req.submittedData.email || req.submittedData.mobile} &bull;{" "}
                  {req.submittedData.departmentOrProgram}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {req.accountType === "STAFF" && (
                  <Select
                    className="w-48"
                    value={selectedRoleMap[req.id] ?? ""}
                    onChange={(e) =>
                      setSelectedRoleMap((p) => ({ ...p, [req.id]: e.target.value }))
                    }
                  >
                    <option value="">Assign Staff Role...</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                )}
                <Button size="sm" onClick={() => handleApproval(req.id, "APPROVED")}>
                  <Check className="h-4 w-4" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => handleApproval(req.id, "REJECTED")}
                >
                  <X className="h-4 w-4" /> Reject
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Pending Password Resets */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" /> Password Reset Requests ({pendingResets.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {pendingResets.length === 0 && (
            <p className="text-sm text-slate-500">No pending password reset requests.</p>
          )}
          {pendingResets.map((r) => (
            <div key={r.id} className="p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-medium">{r.identifier}</div>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Temporary password (min 8 chars)"
                  value={tempPasswords[r.id] ?? ""}
                  onChange={(e) =>
                    setTempPasswords((p) => ({ ...p, [r.id]: e.target.value }))
                  }
                  className="w-60"
                />
                <Button size="sm" onClick={() => handlePasswordReset(r.id)}>
                  Set Temp Password
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Active Directory */}
      <Card>
        <CardHeader>
          <CardTitle>All Users ({members.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Portal Role</th>
                <th className="py-2 pr-4">User ID</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-4 font-medium">{m.fullName}</td>
                  <td className="py-2.5 pr-4 text-xs">{m.accountType}</td>
                  <td className="py-2.5 pr-4 text-xs">{m.email || m.mobile}</td>
                  <td className="py-2.5">
                    <Badge
                      variant={
                        m.status === "ACTIVE"
                          ? "success"
                          : m.status === "PENDING_APPROVAL"
                          ? "warning"
                          : "danger"
                      }
                    >
                      {m.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
