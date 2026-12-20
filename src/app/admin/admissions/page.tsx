"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, Award, ArrowRightCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Inst { id: string; name: string }
interface Prog { id: string; name: string; instituteId: string }
interface Consultant { id: string; name: string; referralCode: string }
interface Lead {
  id: string;
  fullName: string;
  phone: string;
  source: string;
  stage: string;
  duplicateFlag: boolean;
}
interface Application {
  id: string;
  applicationNumber: string;
  fullName: string;
  phone: string;
  category: string;
  meritScore: number;
  status: string;
  convertedStudentId: string | null;
}

export default function AdmissionsPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);

  const [instituteId, setInstituteId] = useState("");
  const [programId, setProgramId] = useState("");
  const [consultantId, setConsultantId] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [meritPct, setMeritPct] = useState("85");
  const [category, setCategory] = useState("GENERAL");

  async function load() {
    const res = await fetch("/api/admissions");
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setPrograms(d.programs ?? []);
    setConsultants(d.consultants ?? []);
    setLeads(d.leads ?? []);
    setApplications(d.applications ?? []);
    if (!instituteId && d.institutes?.[0]) setInstituteId(d.institutes[0].id);
    if (!programId && d.programs?.[0]) setProgramId(d.programs[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createApplication(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/admissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_APPLICATION",
        instituteId,
        programId,
        consultantId: consultantId || undefined,
        fullName,
        phone,
        category,
        meritScore: Math.round(Number(meritPct) * 100),
      }),
    });
    setFullName("");
    setPhone("");
    await load();
  }

  async function runMeritList() {
    if (!programId) return;
    await fetch("/api/admissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "GENERATE_MERIT_LIST", programId }),
    });
    await load();
  }

  async function convertToStudent(applicationId: string) {
    await fetch("/api/admissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CONVERT_TO_STUDENT", applicationId }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Admissions, Seat Matrix &amp; Merit Engine</h1>
          <p className="text-sm text-slate-500">
            Manage enquiries, applications, consultant attribution, merit lists, and 1-click student conversion.
          </p>
        </div>
        <Button onClick={runMeritList}>
          <Award className="h-4 w-4" /> Generate Merit List
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-4 w-4" /> New Admission Application
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createApplication} className="grid sm:grid-cols-3 gap-4">
            <div>
              <Label>Institute</Label>
              <Select value={instituteId} onChange={(e) => setInstituteId(e.target.value)} className="mt-1">
                {institutes.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Program</Label>
              <Select value={programId} onChange={(e) => setProgramId(e.target.value)} className="mt-1">
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Consultant Attribution (Optional)</Label>
              <Select value={consultantId} onChange={(e) => setConsultantId(e.target.value)} className="mt-1">
                <option value="">Direct / Walk-in</option>
                {consultants.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.referralCode})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Applicant Name</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>10-digit Mobile</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} required className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Merit %</Label>
                <Input type="number" step="0.01" value={meritPct} onChange={(e) => setMeritPct(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Category</Label>
                <Select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1">
                  <option value="GENERAL">GEN</option>
                  <option value="OBC">OBC</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                  <option value="EWS">EWS</option>
                </Select>
              </div>
            </div>
            <div className="sm:col-span-3">
              <Button type="submit">Submit Application</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Applications ({applications.length}) &bull; Leads ({leads.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">App No</th>
                <th className="py-2 pr-4">Applicant</th>
                <th className="py-2 pr-4">Category</th>
                <th className="py-2 pr-4">Merit Score</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {applications.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs">{a.applicationNumber}</td>
                  <td className="py-2.5 pr-4 font-medium">
                    {a.fullName} <span className="text-xs text-slate-500">({a.phone})</span>
                  </td>
                  <td className="py-2.5 pr-4 text-xs">{a.category}</td>
                  <td className="py-2.5 pr-4">{(a.meritScore / 100).toFixed(2)}%</td>
                  <td className="py-2.5 pr-4">
                    <Badge
                      variant={
                        a.status === "ADMITTED"
                          ? "success"
                          : a.status === "OFFERED"
                          ? "default"
                          : "warning"
                      }
                    >
                      {a.status}
                    </Badge>
                  </td>
                  <td className="py-2.5">
                    {!a.convertedStudentId && (
                      <Button size="sm" variant="outline" onClick={() => convertToStudent(a.id)}>
                        <ArrowRightCircle className="h-3.5 w-3.5" /> Convert to Student
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {applications.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No applications submitted yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
