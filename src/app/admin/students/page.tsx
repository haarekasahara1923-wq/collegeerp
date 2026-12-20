"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface StudentRow {
  id: string;
  enrollmentNumber: string;
  fullName: string;
  mobile: string;
  email: string | null;
  category: string | null;
  abcId: string | null;
  currentSemester: number;
  lifecycleStatus: string;
}

interface Inst { id: string; name: string; shortName: string }
interface Prog { id: string; name: string; code: string }

export default function StudentsSisPage() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);
  const [instituteId, setInstituteId] = useState("");
  const [programId, setProgramId] = useState("");
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [abcId, setAbcId] = useState("");
  const [category, setCategory] = useState("GENERAL");

  async function load() {
    const res = await fetch("/api/students");
    if (!res.ok) return;
    const d = await res.json();
    setStudents(d.students ?? []);
    setInstitutes(d.institutes ?? []);
    setPrograms(d.programs ?? []);
    if (!instituteId && d.institutes?.[0]) setInstituteId(d.institutes[0].id);
    if (!programId && d.programs?.[0]) setProgramId(d.programs[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instituteId,
        programId,
        fullName,
        mobile,
        email,
        abcId,
        category,
      }),
    });
    if (res.ok) {
      setFullName("");
      setMobile("");
      setEmail("");
      setAbcId("");
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Student Information System (SIS 360°)</h1>
        <p className="text-sm text-slate-500">
          Manage student records, ABC/APAAR IDs, lifecycle status, and generate QR-verified certificates &amp; ID cards.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-4 w-4" /> Enroll New Student
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddStudent} className="grid sm:grid-cols-3 gap-4">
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
              <Label>Full Name</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>10-digit Mobile</Label>
              <Input value={mobile} onChange={(e) => setMobile(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Email (Optional)</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>ABC / APAAR ID &amp; Category</Label>
              <div className="flex gap-2 mt-1">
                <Input placeholder="ABC ID" value={abcId} onChange={(e) => setAbcId(e.target.value)} />
                <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-32">
                  <option value="GENERAL">GEN</option>
                  <option value="OBC">OBC</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                  <option value="EWS">EWS</option>
                </Select>
              </div>
            </div>
            <div className="sm:col-span-3">
              <Button type="submit">Add Student</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Enrolled Students ({students.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Enrollment No</th>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Contact</th>
                <th className="py-2 pr-4">Category / ABC</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Certificates / ID</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs">{s.enrollmentNumber}</td>
                  <td className="py-2.5 pr-4 font-medium">{s.fullName}</td>
                  <td className="py-2.5 pr-4 text-xs">{s.mobile}</td>
                  <td className="py-2.5 pr-4 text-xs">
                    {s.category} {s.abcId ? `• ${s.abcId}` : ""}
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant="success">{s.lifecycleStatus}</Badge>
                  </td>
                  <td className="py-2.5 flex gap-2">
                    <a href={`/api/students/${s.id}/certificate?type=ID_CARD`}>
                      <Button size="sm" variant="outline">
                        <Download className="h-3.5 w-3.5" /> ID Card
                      </Button>
                    </a>
                    <a href={`/api/students/${s.id}/certificate?type=BONAFIDE`}>
                      <Button size="sm" variant="outline">
                        <FileText className="h-3.5 w-3.5" /> Bonafide
                      </Button>
                    </a>
                  </td>
                </tr>
              ))}
              {students.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No students enrolled yet.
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
