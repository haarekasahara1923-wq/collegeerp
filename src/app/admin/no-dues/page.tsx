"use client";

import React, { useEffect, useState } from "react";
import { Award, Download, Send, AlertCircle, CheckCircle2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise } from "@/lib/utils";
import { useUiPrefs } from "@/components/providers";

interface Inst {
  id: string;
  name: string;
}

interface Prog {
  id: string;
  name: string;
  instituteId: string;
  durationSemesters: number;
}

interface NoDuesRow {
  studentId: string;
  enrollmentNumber: string;
  fullName: string;
  fatherName: string;
  instituteId: string;
  instituteName: string;
  programId: string;
  programName: string;
  currentSemester: number;
  durationSemesters: number;
  degreeCompleted: boolean;
  totalFeePaise: number;
  paidFeePaise: number;
  remainingFeePaise: number;
  tcUploaded: boolean;
  migrationUploaded: boolean;
  duesList: string[];
  allDuesCleared: boolean;
  noDuesCertificateId: string | null;
  noDuesSerialNumber: string | null;
  publishedToPortal: boolean;
}

export default function NoDuesCertificatePage() {
  const { selectedCollegeId } = useUiPrefs();
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);
  const [rows, setRows] = useState<NoDuesRow[]>([]);

  const [filterInstId, setFilterInstId] = useState(selectedCollegeId);
  const [filterProgId, setFilterProgId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [onlyCompleted, setOnlyCompleted] = useState(false);
  const [msg, setMsg] = useState("");

  async function load(inst = filterInstId, prog = filterProgId) {
    const params = new URLSearchParams();
    if (inst) params.set("instituteId", inst);
    if (prog) params.set("programId", prog);
    const res = await fetch(`/api/admin/no-dues?${params.toString()}`);
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setPrograms(d.programs ?? []);
    setRows(d.rows ?? []);
  }

  useEffect(() => {
    setFilterInstId(selectedCollegeId);
    setFilterProgId("");
  }, [selectedCollegeId]);

  useEffect(() => {
    load(filterInstId, filterProgId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterInstId, filterProgId]);

  async function handleAction(studentId: string, action: "GENERATE" | "PUBLISH") {
    setMsg("");
    const res = await fetch("/api/admin/no-dues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, studentId }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Action failed");
      return;
    }
    setMsg(
      action === "PUBLISH"
        ? `No Dues Certificate (${d.serialNumber}) published to Student Portal!`
        : `No Dues Certificate (${d.serialNumber}) generated!`
    );
    await load();
  }

  const visiblePrograms = filterInstId
    ? programs.filter((p) => p.instituteId === filterInstId)
    : programs;

  const filteredRows = rows.filter((r) => {
    if (onlyCompleted && !r.degreeCompleted) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.enrollmentNumber.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Award className="h-6 w-6 text-blue-600" /> No Dues Certificate &amp; Clearance
          </h1>
          <p className="text-sm text-slate-500">
            College-wise &amp; Course-wise clearance check (Fee Ledger + TC &amp; Migration). Generate PDF &amp; publish to Student Portal.
          </p>
        </div>
        {msg && <Badge variant="success">{msg}</Badge>}
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filter by College &amp; Course / Program</CardTitle>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-4 gap-3 items-end">
          <div>
            <Label className="text-xs">College / Institute</Label>
            <Select
              value={filterInstId}
              onChange={(e) => {
                setFilterInstId(e.target.value);
                setFilterProgId("");
              }}
              className="mt-1"
            >
              <option value="">All Colleges</option>
              {institutes.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label className="text-xs">Course / Program</Label>
            <Select
              value={filterProgId}
              onChange={(e) => setFilterProgId(e.target.value)}
              className="mt-1"
            >
              <option value="">All Courses</option>
              {visiblePrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.durationSemesters} Sem)
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label className="text-xs">Search Student / Enrollment No.</Label>
            <div className="relative mt-1">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-3 text-slate-400" />
              <Input
                placeholder="Name or Enrollment..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 pb-2">
            <input
              id="onlyCompleted"
              type="checkbox"
              checked={onlyCompleted}
              onChange={(e) => setOnlyCompleted(e.target.checked)}
              className="h-4 w-4"
            />
            <Label htmlFor="onlyCompleted" className="text-xs cursor-pointer">
              Final Sem / Completed Only
            </Label>
          </div>
        </CardContent>
      </Card>

      {/* Students Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Students Clearance Register ({filteredRows.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Student &amp; Enrollment</th>
                <th className="py-2 pr-3">College &amp; Course</th>
                <th className="py-2 pr-3">Fee Ledger Status</th>
                <th className="py-2 pr-3">Documents (TC / Migration)</th>
                <th className="py-2 pr-3">Dues / Eligibility</th>
                <th className="py-2">No Dues Certificate</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredRows.map((r) => (
                <tr key={r.studentId}>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-sm">{r.fullName}</div>
                    <div className="font-mono text-slate-500">{r.enrollmentNumber}</div>
                    <div className="mt-0.5">
                      <Badge variant={r.degreeCompleted ? "success" : "secondary"}>
                        Sem {r.currentSemester} / {r.durationSemesters}
                        {r.degreeCompleted ? " (Completed)" : ""}
                      </Badge>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{r.instituteName}</div>
                    <div className="text-slate-500">{r.programName}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div>Paid: {formatPaise(r.paidFeePaise)}</div>
                    <div
                      className={
                        r.remainingFeePaise > 0
                          ? "text-red-600 font-semibold"
                          : "text-emerald-600 font-semibold"
                      }
                    >
                      Due: {formatPaise(r.remainingFeePaise)}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 space-y-1">
                    <div>
                      <Badge variant={r.tcUploaded ? "success" : "danger"}>
                        TC: {r.tcUploaded ? "Uploaded" : "Due"}
                      </Badge>
                    </div>
                    <div>
                      <Badge variant={r.migrationUploaded ? "success" : "danger"}>
                        Migration: {r.migrationUploaded ? "Uploaded" : "Due"}
                      </Badge>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    {r.allDuesCleared ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                        <CheckCircle2 className="h-4 w-4" /> All Dues Cleared
                      </span>
                    ) : (
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                          <AlertCircle className="h-3.5 w-3.5" /> Dues Pending:
                        </span>
                        <ul className="list-disc list-inside text-red-600">
                          {r.duesList.map((d, idx) => (
                            <li key={idx}>{d}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5">
                    {r.allDuesCleared ? (
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {!r.noDuesCertificateId && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAction(r.studentId, "GENERATE")}
                          >
                            Generate
                          </Button>
                        )}
                        <a href={`/api/students/${r.studentId}/no-dues`}>
                          <Button size="sm">
                            <Download className="h-3.5 w-3.5" /> Download PDF
                          </Button>
                        </a>
                        {r.publishedToPortal ? (
                          <Badge variant="success">Published to Portal</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleAction(r.studentId, "PUBLISH")}
                          >
                            <Send className="h-3.5 w-3.5" /> Publish to Student
                          </Button>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">Clear dues to generate</span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No matching students found.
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
