"use client";

import React, { useEffect, useState } from "react";
import { Building, Bus, BookMarked, Briefcase, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Inst { id: string; name: string }

export default function CampusOpsPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [instId, setInstId] = useState("");
  const [tab, setTab] = useState<"HOSTEL" | "TRANSPORT" | "LIBRARY" | "PLACEMENT" | "GRIEVANCE">("HOSTEL");
  const [data, setData] = useState<{
    hostelRooms: Array<{ id: string; hostelName: string; roomNumber: string; capacity: number; occupiedBeds: number }>;
    transportRoutes: Array<{ id: string; routeName: string; vehicleNumber: string; driverName: string }>;
    libraryItems: Array<{ id: string; accessionNumber: string; title: string; author: string; status: string }>;
    placements: Array<{ id: string; companyName: string; driveDate: string; packageLpaX100: number; selectedCount: number }>;
    grievances: Array<{ id: string; category: string; title: string; status: string; isConfidential: boolean }>;
  }>({
    hostelRooms: [],
    transportRoutes: [],
    libraryItems: [],
    placements: [],
    grievances: [],
  });

  const [f1, setF1] = useState("");
  const [f2, setF2] = useState("");
  const [f3, setF3] = useState("");

  async function load() {
    const res = await fetch("/api/campus");
    if (!res.ok) return;
    const d = await res.json();
    setData(d);
    setInstitutes(d.institutes ?? []);
    if (!instId && d.institutes?.[0]) setInstId(d.institutes[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    let payload: Record<string, unknown> = { module: tab, instituteId: instId };
    if (tab === "HOSTEL") payload = { ...payload, hostelName: f1, roomNumber: f2, capacity: 2 };
    if (tab === "TRANSPORT") payload = { ...payload, routeName: f1, vehicleNumber: f2, driverName: f3 };
    if (tab === "LIBRARY") payload = { ...payload, accessionNumber: f1, title: f2, author: f3 };
    if (tab === "PLACEMENT") payload = { ...payload, companyName: f1, driveDate: f2, packageLpaX100: 600, selectedCount: Number(f3) || 0 };
    if (tab === "GRIEVANCE") payload = { module: "GRIEVANCE", category: "ANTI_RAGGING", title: f1, description: f2, isConfidential: true };

    await fetch("/api/campus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setF1("");
    setF2("");
    setF3("");
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Campus Operations</h1>
          <p className="text-sm text-slate-500">
            Hostel, Transport, Library, Placements, and Anti-Ragging / ICC Grievances.
          </p>
        </div>
        <Select value={instId} onChange={(e) => setInstId(e.target.value)} className="w-64">
          {institutes.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </Select>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "HOSTEL" as const, label: "Hostel", icon: <Building className="h-4 w-4" /> },
          { id: "TRANSPORT" as const, label: "Transport", icon: <Bus className="h-4 w-4" /> },
          { id: "LIBRARY" as const, label: "Library", icon: <BookMarked className="h-4 w-4" /> },
          { id: "PLACEMENT" as const, label: "Placements", icon: <Briefcase className="h-4 w-4" /> },
          { id: "GRIEVANCE" as const, label: "Anti-Ragging / ICC", icon: <ShieldAlert className="h-4 w-4" /> },
        ].map((t) => (
          <Button key={t.id} variant={tab === t.id ? "default" : "outline"} size="sm" onClick={() => setTab(t.id)}>
            {t.icon} {t.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Add {tab} Record</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid sm:grid-cols-4 gap-3">
            <Input
              placeholder={
                tab === "HOSTEL" ? "Hostel Name" :
                tab === "TRANSPORT" ? "Route Name" :
                tab === "LIBRARY" ? "Accession No" :
                tab === "PLACEMENT" ? "Company Name" : "Case Title"
              }
              value={f1}
              onChange={(e) => setF1(e.target.value)}
              required
            />
            <Input
              placeholder={
                tab === "HOSTEL" ? "Room Number" :
                tab === "TRANSPORT" ? "Vehicle Number" :
                tab === "LIBRARY" ? "Book Title" :
                tab === "PLACEMENT" ? "Drive Date (YYYY-MM-DD)" : "Confidential Description"
              }
              value={f2}
              onChange={(e) => setF2(e.target.value)}
              required
            />
            {tab !== "HOSTEL" && tab !== "GRIEVANCE" && (
              <Input
                placeholder={
                  tab === "TRANSPORT" ? "Driver Name" :
                  tab === "LIBRARY" ? "Author" : "Selected Count"
                }
                value={f3}
                onChange={(e) => setF3(e.target.value)}
                required
              />
            )}
            <Button type="submit">Add Record</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">{tab} Directory</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {tab === "HOSTEL" && data.hostelRooms.map((r) => (
            <div key={r.id} className="p-2.5 border rounded flex justify-between">
              <span>{r.hostelName} — Room {r.roomNumber}</span>
              <Badge>{r.occupiedBeds} / {r.capacity} Beds</Badge>
            </div>
          ))}
          {tab === "TRANSPORT" && data.transportRoutes.map((r) => (
            <div key={r.id} className="p-2.5 border rounded flex justify-between">
              <span>{r.routeName} ({r.vehicleNumber})</span>
              <span className="text-slate-500">Driver: {r.driverName}</span>
            </div>
          ))}
          {tab === "LIBRARY" && data.libraryItems.map((b) => (
            <div key={b.id} className="p-2.5 border rounded flex justify-between">
              <span>[{b.accessionNumber}] {b.title} by {b.author}</span>
              <Badge variant={b.status === "AVAILABLE" ? "success" : "warning"}>{b.status}</Badge>
            </div>
          ))}
          {tab === "PLACEMENT" && data.placements.map((p) => (
            <div key={p.id} className="p-2.5 border rounded flex justify-between">
              <span>{p.companyName} ({p.driveDate})</span>
              <Badge>{p.selectedCount} Selected &bull; {(p.packageLpaX100 / 100).toFixed(1)} LPA</Badge>
            </div>
          ))}
          {tab === "GRIEVANCE" && data.grievances.map((g) => (
            <div key={g.id} className="p-2.5 border rounded flex justify-between">
              <span>[{g.category}] {g.title}</span>
              <Badge variant={g.status === "RESOLVED" ? "success" : "danger"}>{g.status}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
