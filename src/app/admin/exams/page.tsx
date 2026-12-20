"use client";

import React, { useEffect, useState } from "react";
import { Award, FileCheck, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Inst { id: string; name: string }
interface Prog { id: string; name: string }
interface Course { id: string; code: string; name: string }
interface Student { id: string; fullName: string; enrollmentNumber: string }
interface Exam { id: string; name: string; semesterNumber: number; status: string }
interface Result {
  id: string;
  studentId: string;
  semesterNumber: number;
  sgpaX100: number;
  cgpaX100: number;
  resultStatus: string;
}

export default function ExamsResultsPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<Result[]>([]);

  const [instId, setInstId] = useState("");
  const [progId, setProgId] = useState("");
  const [examName, setExamName] = useState("End-Semester Exam Dec 2026");

  const [selExamId, setSelExamId] = useState("");
  const [selStudentId, setSelStudentId] = useState("");
  const [selCourseId, setSelCourseId] = useState("");
  const [internalMarks, setInternalMarks] = useState("25");
  const [externalMarks, setExternalMarks] = useState("58");

  async function load() {
    const res = await fetch("/api/exams");
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setPrograms(d.programs ?? []);
    setCourses(d.courses ?? []);
    setStudents(d.students ?? []);
    setExams(d.exams ?? []);
    setResults(d.results ?? []);
    if (!instId && d.institutes?.[0]) setInstId(d.institutes[0].id);
    if (!progId && d.programs?.[0]) setProgId(d.programs[0].id);
    if (!selExamId && d.exams?.[0]) setSelExamId(d.exams[0].id);
    if (!selStudentId && d.students?.[0]) setSelStudentId(d.students[0].id);
    if (!selCourseId && d.courses?.[0]) setSelCourseId(d.courses[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_EXAM",
        instituteId: instId,
        programId: progId,
        semesterNumber: 1,
        name: examName,
      }),
    });
    await load();
  }

  async function enterMarks(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ENTER_MARKS",
        examId: selExamId,
        studentId: selStudentId,
        courseId: selCourseId,
        internalMarks: Number(internalMarks),
        externalMarks: Number(externalMarks),
      }),
    });
    alert("Marks saved!");
  }

  async function processResults() {
    if (!selExamId) return;
    await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "PROCESS_RESULTS", examId: selExamId }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Examinations, Marks &amp; SGPA/CGPA Results</h1>
          <p className="text-sm text-slate-500">
            Configure exam cycles, enter internal/external marks, process 10-point UGC SGPA/CGPA, and download QR marksheets.
          </p>
        </div>
        <Button onClick={processResults}>
          <Award className="h-4 w-4" /> Process &amp; Publish Results
        </Button>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Plus className="h-4 w-4" /> Create Exam Cycle</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={createExam} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Select value={instId} onChange={(e) => setInstId(e.target.value)}>
                  {institutes.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </Select>
                <Select value={progId} onChange={(e) => setProgId(e.target.value)}>
                  {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </div>
              <Input value={examName} onChange={(e) => setExamName(e.target.value)} required />
              <Button type="submit" size="sm">Create Exam</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Enter Student Marks</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={enterMarks} className="space-y-3">
              <Select value={selExamId} onChange={(e) => setSelExamId(e.target.value)}>
                {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
              </Select>
              <div className="grid grid-cols-2 gap-3">
                <Select value={selStudentId} onChange={(e) => setSelStudentId(e.target.value)}>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
                </Select>
                <Select value={selCourseId} onChange={(e) => setSelCourseId(e.target.value)}>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Internal (Max 30)</Label>
                  <Input type="number" value={internalMarks} onChange={(e) => setInternalMarks(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">External (Max 70)</Label>
                  <Input type="number" value={externalMarks} onChange={(e) => setExternalMarks(e.target.value)} />
                </div>
              </div>
              <Button type="submit" size="sm">Save Marks</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Published Results ({results.length})</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Semester</th>
                <th className="py-2 pr-4">SGPA</th>
                <th className="py-2 pr-4">CGPA</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Marksheet PDF (QR Verified)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {results.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4">Sem {r.semesterNumber}</td>
                  <td className="py-2.5 pr-4 font-bold">{(r.sgpaX100 / 100).toFixed(2)}</td>
                  <td className="py-2.5 pr-4 font-bold">{(r.cgpaX100 / 100).toFixed(2)}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={r.resultStatus === "PASS" ? "success" : "danger"}>{r.resultStatus}</Badge>
                  </td>
                  <td className="py-2.5">
                    <a href={`/api/exams/marksheet/${r.id}`}>
                      <Button size="sm" variant="outline">
                        <FileCheck className="h-3.5 w-3.5" /> Download Marksheet
                      </Button>
                    </a>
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
