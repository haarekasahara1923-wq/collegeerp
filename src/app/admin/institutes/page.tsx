"use client";

import React, { useEffect, useState } from "react";
import { Plus, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface InstituteRow {
  id: string;
  instituteCode: string;
  name: string;
  shortName: string;
  city: string | null;
  state: string | null;
  affiliationNumber: string | null;
  aisheCode: string | null;
  naacGrade: string | null;
  isActive: boolean;
}

export default function InstitutesPage() {
  const [list, setList] = useState<InstituteRow[]>([]);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [affiliationNumber, setAffiliationNumber] = useState("");
  const [aisheCode, setAisheCode] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/institutes");
    if (res.ok) {
      const data = await res.json();
      setList(data.institutes ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/admin/institutes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        shortName,
        city,
        state,
        affiliationNumber,
        aisheCode,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setName("");
      setShortName("");
      setCity("");
      setState("");
      setAffiliationNumber("");
      setAisheCode("");
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Institutes / Colleges</h1>
        <p className="text-sm text-slate-500">
          Manage constituent schools, campuses, or affiliated colleges under your organisation.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" /> Add New Institute / College
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid sm:grid-cols-3 gap-4">
            <div>
              <Label>Institute Full Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Short Name / Code</Label>
              <Input value={shortName} onChange={(e) => setShortName(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>City</Label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>State</Label>
              <Input value={state} onChange={(e) => setState(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Affiliation Number (Optional)</Label>
              <Input value={affiliationNumber} onChange={(e) => setAffiliationNumber(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>AISHE Code (Optional)</Label>
              <Input value={aisheCode} onChange={(e) => setAisheCode(e.target.value)} className="mt-1" />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={saving}>
                {saving ? "Adding..." : "Add Institute"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" /> Registered Institutes ({list.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Institute Code</th>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Location</th>
                <th className="py-2 pr-4">Affiliation / AISHE</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((inst) => (
                <tr key={inst.id}>
                  <td className="py-3 pr-4 font-mono text-xs">{inst.instituteCode}</td>
                  <td className="py-3 pr-4 font-medium">
                    {inst.name} <span className="text-xs text-slate-500">({inst.shortName})</span>
                  </td>
                  <td className="py-3 pr-4 text-xs">
                    {inst.city}, {inst.state}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-500">
                    {inst.affiliationNumber || "—"} / {inst.aisheCode || "—"}
                  </td>
                  <td className="py-3">
                    <Badge variant={inst.isActive ? "success" : "secondary"}>
                      {inst.isActive ? "Active" : "Inactive"}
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
