"use client";

import React, { useEffect, useState } from "react";
import { CheckSquare, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface SummaryRow {
  studentId: string;
  fullName: string;
  enrollmentNumber: string;
  totalClasses: number;
  presentClasses: number;
  attendancePct: number;
  examEligible: boolean;
}
interface CourseOpt { id: string; code: string; name: string }
interface Notice { id: string; title: string; body: string; targetAudience: string }

export default function AttendanceLmsPage() {
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);

  const [studentId, setStudentId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState("PRESENT");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");

  async function load() {
    const res = await fetch("/api/attendance");
    if (!res.ok) return;
    const d = await res.json();
    setSummary(d.summary ?? []);
    setCourses(d.courses ?? []);
    setNotices(d.notices ?? []);
    if (!studentId && d.summary?.[0]) setStudentId(d.summary[0].studentId);
    if (!courseId && d.courses?.[0]) setCourseId(d.courses[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function markAttendance(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "MARK_ATTENDANCE",
        studentId,
        courseId,
        attendanceDate: new Date().toISOString().slice(0, 10),
        status,
      }),
    });
    await load();
  }

  async function postNotice(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "POST_NOTICE",
        title: noticeTitle,
        body: noticeBody,
        targetAudience: "ALL",
      }),
    });
    setNoticeTitle("");
    setNoticeBody("");
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Attendance, Shortage &amp; LMS Notices</h1>
        <p className="text-sm text-slate-500">
          Track subject-wise attendance, 75% exam eligibility shortage list, and publish circulars.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckSquare className="h-4 w-4" /> Quick Mark Attendance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={markAttendance} className="space-y-3">
              <div>
                <Label>Student</Label>
                <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-1">
                  {summary.map((s) => (
                    <option key={s.studentId} value={s.studentId}>
                      {s.fullName} ({s.enrollmentNumber})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Course</Label>
                  <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="mt-1">
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} - {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1">
                    <option value="PRESENT">Present</option>
                    <option value="ABSENT">Absent</option>
                    <option value="MEDICAL_LEAVE">Medical Leave</option>
                    <option value="DUTY_LEAVE">Duty Leave</option>
                  </Select>
                </div>
              </div>
              <Button type="submit" size="sm">Save Attendance</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4" /> Publish Notice / Circular
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={postNotice} className="space-y-3">
              <Input
                placeholder="Circular Title"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                required
              />
              <Input
                placeholder="Message / Details"
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                required
              />
              <Button type="submit" size="sm">Publish Notice</Button>
            </form>
            <div className="mt-3 space-y-1 text-xs">
              {notices.slice(0, 3).map((n) => (
                <div key={n.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800">
                  <strong>{n.title}</strong> — {n.body}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Attendance &amp; Exam Eligibility Summary</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Enrollment</th>
                <th className="py-2 pr-4">Student</th>
                <th className="py-2 pr-4">Classes</th>
                <th className="py-2 pr-4">Attendance %</th>
                <th className="py-2">Exam Eligibility (&ge;75%)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {summary.map((s) => (
                <tr key={s.studentId}>
                  <td className="py-2 pr-4 font-mono text-xs">{s.enrollmentNumber}</td>
                  <td className="py-2 pr-4 font-medium">{s.fullName}</td>
                  <td className="py-2 pr-4">{s.presentClasses} / {s.totalClasses}</td>
                  <td className="py-2 pr-4 font-semibold">{s.attendancePct}%</td>
                  <td className="py-2">
                    <Badge variant={s.examEligible ? "success" : "danger"}>
                      {s.examEligible ? "Eligible" : "Shortage"}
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
