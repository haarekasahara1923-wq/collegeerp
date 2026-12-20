"use client";

import React, { useEffect, useState } from "react";
import { Shield, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface RoleRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystemTemplate: boolean;
}

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [resources, setResources] = useState<string[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<Record<string, boolean>>({});

  async function load() {
    const res = await fetch("/api/admin/roles");
    if (res.ok) {
      const data = await res.json();
      setRoles(data.roles ?? []);
      setResources(data.resources ?? []);
      setActions(data.actions ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    const permissions = Object.entries(selectedPerms)
      .filter(([, checked]) => checked)
      .map(([key]) => {
        const [resource, action] = key.split(":");
        return { resource, action };
      });

    const res = await fetch("/api/admin/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, code, permissions }),
    });
    if (res.ok) {
      setName("");
      setCode("");
      setSelectedPerms({});
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Staff Roles &amp; Permission Matrix</h1>
        <p className="text-sm text-slate-500">
          Customize role templates (Principal, HOD, Faculty, Accountant, Exam Cell, etc.) or create custom roles.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {roles.map((r) => (
          <Card key={r.id}>
            <CardHeader>
              <CardTitle className="text-base flex items-center justify-between">
                <span>{r.name}</span>
                <Badge variant={r.isSystemTemplate ? "default" : "secondary"}>
                  {r.isSystemTemplate ? "Template" : "Custom"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              {r.description || r.code}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" /> Create Custom Staff Role
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateRole} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label>Role Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Accounts Head"
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Role Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. ACCOUNTS_HEAD"
                  required
                  className="mt-1 font-mono"
                />
              </div>
            </div>

            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 border-b">
                  <tr>
                    <th className="p-2 text-left">Module / Resource</th>
                    {actions.map((a) => (
                      <th key={a} className="p-2 text-center capitalize">
                        {a}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {resources.map((res) => (
                    <tr key={res}>
                      <td className="p-2 font-medium capitalize">{res.replace(/_/g, " ")}</td>
                      {actions.map((act) => {
                        const key = `${res}:${act}`;
                        return (
                          <td key={key} className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedPerms[key])}
                              onChange={(e) =>
                                setSelectedPerms((p) => ({ ...p, [key]: e.target.checked }))
                              }
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Button type="submit">
              <Shield className="h-4 w-4" /> Save Custom Role
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
