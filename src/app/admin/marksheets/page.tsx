"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Upload, FileCheck, Eye, Download, Plus, Edit, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface StudentOpt {
  id: string;
  enrollmentNumber: string;
  fullName: string;
  mobile: string;
}

interface MarksheetRow {
  id: string;
  studentId: string;
  enrollmentNumber: string;
  studentName: string;
  semesterLabel: string;
  receivingDate: string | null;
  deliveredDate: string | null;
  deliveredToName: string | null;
  deliveredToMobile: string | null;
  fileName: string | null;
  fileMimeType: string | null;
}

export default function MarksheetsPage() {
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [marksheets, setMarksheets] = useState<MarksheetRow[]>([]);

  // New Marksheet Entry
  const [studentId, setStudentId] = useState("");
  const [semesterLabel, setSemesterLabel] = useState("Sem 1");
  const [receivingDate, setReceivingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [deliveredDate, setDeliveredDate] = useState("");
  const [deliveredToName, setDeliveredToName] = useState("");
  const [deliveredToMobile, setDeliveredToMobile] = useState("");
  const [duesPopup, setDuesPopup] = useState<{ message: string; duesList: string[] } | null>(null);
  const [fileData, setFileData] = useState<{
    fileName: string;
    fileMimeType: string;
    fileDataUrl: string;
  } | null>(null);

  // Delivery Edit Modal
  const [editing, setEditing] = useState<MarksheetRow | null>(null);
  const [editDelDate, setEditDelDate] = useState("");
  const [editDelName, setEditDelName] = useState("");
  const [editDelMobile, setEditDelMobile] = useState("");

  async function load() {
    const res = await fetch("/api/marksheets");
    if (!res.ok) return;
    const d = await res.json();
    setMarksheets(d.marksheets ?? []);
    setStudents(d.students ?? []);
    if (!studentId && d.students?.[0]) setStudentId(d.students[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function readFileAsDataUrl(file: File): Promise<{ fileName: string; fileMimeType: string; fileDataUrl: string }> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          fileName: file.name,
          fileMimeType: file.type || "application/octet-stream",
          fileDataUrl: typeof reader.result === "string" ? reader.result : "",
        });
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/marksheets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId,
        semesterLabel,
        receivingDate,
        deliveredDate,
        deliveredToName,
        deliveredToMobile,
        ...(fileData ?? {}),
      }),
    });
    if (res.ok) {
      setDeliveredDate("");
      setDeliveredToName("");
      setDeliveredToMobile("");
      setFileData(null);
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      if (err.code === "NO_DUES_REQUIRED") {
        setDuesPopup({
          message: err.error || "Clear the dues first!",
          duesList: err.duesList ?? [],
        });
      }
    }
  }

  async function handleInlineUpload(marksheetId: string, file: File | null) {
    if (!file) return;
    const payload = await readFileAsDataUrl(file);
    await fetch("/api/marksheets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: marksheetId, ...payload }),
    });
    await load();
  }

  async function saveDeliveryEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch("/api/marksheets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editing.id,
        deliveredDate: editDelDate,
        deliveredToName: editDelName,
        deliveredToMobile: editDelMobile,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (err.code === "NO_DUES_REQUIRED") {
        setEditing(null);
        setDuesPopup({
          message: err.error || "Clear the dues first!",
          duesList: err.duesList ?? [],
        });
        return;
      }
    }
    setEditing(null);
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">University Marksheets Register</h1>
        <p className="text-sm text-slate-500">
          Track marksheets received from University, upload PDF/JPEG (no size limit) before delivery, and sync automatically with Student Information.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" /> Record Received University Marksheet
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Label>Student (Enrollment No. — Name)</Label>
              <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-1">
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.enrollmentNumber} — {s.fullName} ({s.mobile})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Semester / Year</Label>
              <Input value={semesterLabel} onChange={(e) => setSemesterLabel(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Receiving Date (From University)</Label>
              <Input type="date" value={receivingDate} onChange={(e) => setReceivingDate(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Delivered Date (Optional)</Label>
              <Input type="date" value={deliveredDate} onChange={(e) => setDeliveredDate(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Delivered To Whom (Name)</Label>
              <Input value={deliveredToName} onChange={(e) => setDeliveredToName(e.target.value)} placeholder="Recipient name" className="mt-1" />
            </div>
            <div>
              <Label>Delivered To Mobile No.</Label>
              <Input value={deliveredToMobile} onChange={(e) => setDeliveredToMobile(e.target.value)} placeholder="10-digit mobile" className="mt-1" />
            </div>
            <div className="sm:col-span-2">
              <Label>Upload Marksheet (PDF / JPEG — No Size Restriction)</Label>
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setFileData(await readFileAsDataUrl(f));
                }}
                className="mt-1"
              />
              {fileData && (
                <div className="text-xs text-emerald-600 mt-1">✓ Ready to save: {fileData.fileName}</div>
              )}
            </div>
            <div className="sm:col-span-3">
              <Button type="submit">
                <FileCheck className="h-4 w-4" /> Save Marksheet Record
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Received &amp; Delivered Marksheets ({marksheets.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Enrollment No.</th>
                <th className="py-2 pr-3">Student Name</th>
                <th className="py-2 pr-3">Sem</th>
                <th className="py-2 pr-3">Receiving Date</th>
                <th className="py-2 pr-3">Delivered Date</th>
                <th className="py-2 pr-3">Delivered To (Name &amp; Mobile)</th>
                <th className="py-2">Upload Marksheet / Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {marksheets.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3 font-mono">{m.enrollmentNumber}</td>
                  <td className="py-2.5 pr-3 font-semibold text-sm">{m.studentName}</td>
                  <td className="py-2.5 pr-3">{m.semesterLabel}</td>
                  <td className="py-2.5 pr-3">{m.receivingDate || "—"}</td>
                  <td className="py-2.5 pr-3">
                    {m.deliveredDate ? (
                      <Badge variant="success">{m.deliveredDate}</Badge>
                    ) : (
                      <Badge variant="warning">Pending Delivery</Badge>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    {m.deliveredToName ? (
                      <div>
                        <div className="font-medium">{m.deliveredToName}</div>
                        <div className="font-mono text-slate-500">{m.deliveredToMobile || "—"}</div>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{m.fileName ? "Re-upload" : "Upload Marksheet"}</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          className="hidden"
                          onChange={(e) => handleInlineUpload(m.id, e.target.files?.[0] ?? null)}
                        />
                      </label>

                      {m.fileName && (
                        <>
                          <a href={`/api/marksheets/${m.id}/file`} target="_blank" rel="noreferrer">
                            <Button size="sm" variant="outline">
                              <Eye className="h-3.5 w-3.5" /> View
                            </Button>
                          </a>
                          <a href={`/api/marksheets/${m.id}/file?download=1`}>
                            <Button size="sm" variant="outline">
                              <Download className="h-3.5 w-3.5" /> Download
                            </Button>
                          </a>
                        </>
                      )}

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(m);
                          setEditDelDate(m.deliveredDate ?? new Date().toISOString().slice(0, 10));
                          setEditDelName(m.deliveredToName ?? m.studentName);
                          setEditDelMobile(m.deliveredToMobile ?? "");
                        }}
                      >
                        <Edit className="h-3.5 w-3.5" /> Delivery
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {marksheets.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No marksheets recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {editing && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <CardHeader>
              <CardTitle className="text-base">
                Update Delivery — {editing.studentName} ({editing.semesterLabel})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveDeliveryEdit} className="space-y-3">
                <div>
                  <Label className="text-xs">Delivered Date</Label>
                  <Input type="date" value={editDelDate} onChange={(e) => setEditDelDate(e.target.value)} required className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Delivered To Whom (Name)</Label>
                  <Input value={editDelName} onChange={(e) => setEditDelName(e.target.value)} required className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Delivered To Mobile No.</Label>
                  <Input value={editDelMobile} onChange={(e) => setEditDelMobile(e.target.value)} required className="mt-1" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                  <Button type="submit">Save Delivery</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Clear the Dues First Pop-up */}
      {duesPopup && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setDuesPopup(null)}
        >
          <Card
            className="w-full max-w-md border-red-200 dark:border-red-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-red-600">
                <AlertTriangle className="h-5 w-5" /> Marksheet Delivery Blocked
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="font-semibold">{duesPopup.message}</p>
              {duesPopup.duesList.length > 0 && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 space-y-1">
                  <div className="font-semibold">Pending Dues:</div>
                  <ul className="list-disc list-inside">
                    {duesPopup.duesList.map((d, idx) => (
                      <li key={idx}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Link href="/admin/no-dues">
                  <Button variant="outline" size="sm">
                    Open No Dues Certificate →
                  </Button>
                </Link>
                <Button size="sm" onClick={() => setDuesPopup(null)}>
                  OK
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
