"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, FileText, Download, Edit, Ban, CheckCircle, Trash2 } from "lucide-react";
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
  fatherName: string | null;
  motherName: string | null;
  dob: string | null;
  address: string | null;
  mobile: string;
  whatsappNo: string | null;
  email: string | null;
  category: string | null;
  abcId: string | null;
  samagraId: string | null;
  panNumber: string | null;
  aadhaarMasked: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  ifscCode: string | null;
  documentsJson: Record<string, { name: string; mimeType: string; dataUrl: string }> | null;
  currentSemester: number;
  isBlocked: boolean;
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

  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [editDocs, setEditDocs] = useState<Record<string, { name: string; mimeType: string; dataUrl: string }>>({});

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

  function openEdit(s: StudentRow) {
    setEditing(s);
    setEditDocs({});
    setEditForm({
      enrollmentNumber: s.enrollmentNumber,
      fullName: s.fullName,
      fatherName: s.fatherName ?? "",
      motherName: s.motherName ?? "",
      dob: s.dob ?? "",
      address: s.address ?? "",
      mobile: s.mobile,
      whatsappNo: s.whatsappNo ?? "",
      email: s.email ?? "",
      category: s.category ?? "GENERAL",
      abcId: s.abcId ?? "",
      samagraId: s.samagraId ?? "",
      panNumber: s.panNumber ?? "",
      bankName: s.bankName ?? "",
      bankAccountNo: s.bankAccountNo ?? "",
      ifscCode: s.ifscCode ?? "",
      currentSemester: String(s.currentSemester),
    });
  }

  function handleEditDocUpload(docKey: string, file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      setEditDocs((prev) => ({
        ...prev,
        [docKey]: { name: file.name, mimeType: file.type || "application/octet-stream", dataUrl },
      }));
    };
    reader.readAsDataURL(file);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    await fetch(`/api/students/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE",
        ...editForm,
        currentSemester: Number(editForm.currentSemester || 1),
        ...(Object.keys(editDocs).length > 0 ? { documentsJson: editDocs } : {}),
      }),
    });
    setEditing(null);
    await load();
  }

  async function toggleBlock(s: StudentRow) {
    await fetch(`/api/students/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TOGGLE_BLOCK", isBlocked: !s.isBlocked }),
    });
    await load();
  }

  async function deleteStudent(s: StudentRow) {
    if (!confirm(`Delete student "${s.fullName}"?`)) return;
    await fetch(`/api/students/${s.id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Student Information System (SIS 360°)</h1>
        <p className="text-sm text-slate-500">
          Complete student directory with Edit, Block/Unblock, Delete, and QR-verified Certificates.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-4 w-4" /> Quick Enroll Student
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddStudent} className="grid sm:grid-cols-3 gap-4">
            <div>
              <Label>Institute</Label>
              <Select value={instituteId} onChange={(e) => setInstituteId(e.target.value)} className="mt-1">
                {institutes.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Program</Label>
              <Select value={programId} onChange={(e) => setProgramId(e.target.value)} className="mt-1">
                {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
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
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Enroll No</th>
                <th className="py-2 pr-3">Student &amp; Parents</th>
                <th className="py-2 pr-3">Contact &amp; Address</th>
                <th className="py-2 pr-3">IDs (Aadhaar/PAN/Samagra/APAAR)</th>
                <th className="py-2 pr-3">Bank Details</th>
                <th className="py-2 pr-3">TC &amp; Migration</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-3 font-mono">
                    {s.enrollmentNumber}
                    <div className="text-slate-400">Sem {s.currentSemester}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-sm">{s.fullName}</div>
                    <div className="text-slate-500">F: {s.fatherName || "—"} | M: {s.motherName || "—"}</div>
                    <div className="text-slate-400">DOB: {s.dob || "—"} | {s.category}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div>M: {s.mobile} {s.whatsappNo ? `(WA: ${s.whatsappNo})` : ""}</div>
                    <div className="text-slate-500">{s.email || "—"}</div>
                    <div className="text-slate-400 truncate max-w-[160px]">{s.address || "—"}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div>Aadhaar: {s.aadhaarMasked || "—"}</div>
                    <div>PAN: {s.panNumber || "—"}</div>
                    <div>Samagra: {s.samagraId || "—"} | APAAR: {s.abcId || "—"}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div>{s.bankName || "—"}</div>
                    <div className="font-mono">{s.bankAccountNo || "—"}</div>
                    <div className="font-mono text-slate-400">{s.ifscCode || ""}</div>
                  </td>
                  <td className="py-2.5 pr-3 space-y-1">
                    <div>
                      <Badge variant={s.documentsJson?.["TC (Transfer Certificate)"] ? "success" : "danger"}>
                        TC: {s.documentsJson?.["TC (Transfer Certificate)"] ? "Uploaded" : "Pending"}
                      </Badge>
                    </div>
                    <div>
                      <Badge variant={s.documentsJson?.["Migration Certificate"] ? "success" : "danger"}>
                        Migration: {s.documentsJson?.["Migration Certificate"] ? "Uploaded" : "Pending"}
                      </Badge>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={s.isBlocked ? "danger" : "success"}>
                      {s.isBlocked ? "BLOCKED" : s.lifecycleStatus}
                    </Badge>
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => openEdit(s)}>
                        <Edit className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant={s.isBlocked ? "default" : "secondary"}
                        onClick={() => toggleBlock(s)}
                      >
                        {s.isBlocked ? <CheckCircle className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                        {s.isBlocked ? "Unblock" : "Block"}
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => deleteStudent(s)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                      <a href={`/api/students/${s.id}/certificate?type=ID_CARD`}>
                        <Button size="sm" variant="ghost"><Download className="h-3.5 w-3.5" /> ID</Button>
                      </a>
                      <a href={`/api/students/${s.id}/certificate?type=BONAFIDE`}>
                        <Button size="sm" variant="ghost"><FileText className="h-3.5 w-3.5" /> Bonafide</Button>
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
              {students.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    No students enrolled yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Full Edit Student Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setEditing(null)}
        >
          <Card className="w-full max-w-3xl my-8" onClick={(e) => e.stopPropagation()}>
            <CardHeader>
              <CardTitle>Edit Student — {editing.fullName}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveEdit} className="grid sm:grid-cols-3 gap-3">
                {[
                  ["enrollmentNumber", "Enrollment No."],
                  ["fullName", "Full Name"],
                  ["fatherName", "Father's Name"],
                  ["motherName", "Mother's Name"],
                  ["dob", "Date of Birth"],
                  ["address", "Address"],
                  ["mobile", "Mobile No."],
                  ["whatsappNo", "WhatsApp No."],
                  ["email", "Email ID"],
                  ["category", "Caste / Category"],
                  ["abcId", "APAAR / ABC ID"],
                  ["samagraId", "Samagra ID"],
                  ["panNumber", "PAN No."],
                  ["bankName", "Bank Name"],
                  ["bankAccountNo", "Bank Account No."],
                  ["ifscCode", "IFSC Code"],
                  ["currentSemester", "Semester"],
                ].map(([key, label]) => (
                  <div key={key}>
                    <Label className="text-xs">{label}</Label>
                    <Input
                      value={editForm[key] ?? ""}
                      onChange={(e) => setEditForm((p) => ({ ...p, [key]: e.target.value }))}
                      className="mt-1"
                    />
                  </div>
                ))}
                <div>
                  <Label className="text-xs">Upload TC (Transfer Certificate)</Label>
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={(e) => handleEditDocUpload("TC (Transfer Certificate)", e.target.files?.[0] ?? null)}
                    className="mt-1 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Upload Migration Certificate</Label>
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={(e) => handleEditDocUpload("Migration Certificate", e.target.files?.[0] ?? null)}
                    className="mt-1 text-xs"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end gap-2 pt-3">
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                  <Button type="submit">Save Changes</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
