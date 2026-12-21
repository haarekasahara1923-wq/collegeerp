"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Download, Check, X, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface StaffOpt {
  id: string;
  fullName: string;
}

interface DailyRow {
  userId: string;
  fullName: string;
  designation: string;
  employeeCode: string;
  date: string;
  inTime: string;
  outTime: string;
  status: string;
  presentDays: number;
  approvedLeaveDays: number;
  lwpDays: number;
}

interface LeaveRow {
  id: string;
  staffName: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string | null;
  status: string;
}

export default function StaffAttendanceAdminPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [userIdFilter, setUserIdFilter] = useState("");
  const [staffList, setStaffList] = useState<StaffOpt[]>([]);
  const [dailyRows, setDailyRows] = useState<DailyRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  async function load(targetDate = date, targetUser = userIdFilter) {
    const params = new URLSearchParams({ date: targetDate });
    if (targetUser) params.set("userId", targetUser);
    const res = await fetch(`/api/admin/staff-attendance?${params.toString()}`);
    if (!res.ok) return;
    const d = await res.json();
    setStaffList(d.staffList ?? []);
    setDailyRows(d.dailyRows ?? []);
    setLeaves(d.leaves ?? []);
  }

  useEffect(() => {
    load(date, userIdFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, userIdFilter]);

  async function reviewLeave(leaveId: string, decision: "APPROVED" | "REJECTED") {
    await fetch("/api/admin/staff-attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "REVIEW_LEAVE",
        leaveId,
        decision,
        rejectionReason: rejectReasons[leaveId] || "",
      }),
    });
    await load(date, userIdFilter);
  }

  const downloadUrl = `/api/admin/staff-attendance?format=pdf&date=${date}${
    userIdFilter ? `&userId=${userIdFilter}` : ""
  }`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Staff Attendance (In/Out) &amp; Leave Approvals</h1>
          <p className="text-sm text-slate-500">
            Select any calendar date to view Staff In/Out logs, Approved Leaves, LWP/Absents &amp; download reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/hr">
            <Button variant="outline">
              <Users className="h-4 w-4" /> Manage Staff &amp; Payroll
            </Button>
          </Link>
          <a href={downloadUrl}>
            <Button>
              <Download className="h-4 w-4" />
              {userIdFilter ? "Download Selected Staff PDF" : "Download All Staff Attendance PDF"}
            </Button>
          </a>
        </div>
      </div>

      {/* Calendar Date & Staff Filter */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Calendar className="h-4 w-4" /> Calendar &amp; Staff Filter
          </CardTitle>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-3 gap-4 items-end">
          <div>
            <Label className="text-xs">Select Date (Calendar)</Label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label className="text-xs">Filter by Staff Member</Label>
            <Select
              value={userIdFilter}
              onChange={(e) => setUserIdFilter(e.target.value)}
              className="mt-1"
            >
              <option value="">All Staff Members</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </Select>
          </div>
          <div>
            <Button variant="outline" onClick={() => setUserIdFilter("")}>
              Show All Staff
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Daily Attendance & Monthly Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Staff Attendance for {date} ({dailyRows.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Staff Name</th>
                <th className="py-2 pr-3">IN Time</th>
                <th className="py-2 pr-3">OUT Time</th>
                <th className="py-2 pr-3">Day Status</th>
                <th className="py-2">Month Summary (Present / Leave / LWP)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {dailyRows.map((r) => (
                <tr key={r.userId}>
                  <td className="py-2.5 pr-3 font-medium">
                    {r.fullName} <span className="text-slate-400">({r.designation})</span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono">{r.inTime}</td>
                  <td className="py-2.5 pr-3 font-mono">{r.outTime}</td>
                  <td className="py-2.5 pr-3">
                    <Badge
                      variant={
                        r.status === "PRESENT" || r.status === "APPROVED_LEAVE"
                          ? "success"
                          : r.status === "LWP" || r.status === "ABSENT"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {r.status}
                    </Badge>
                  </td>
                  <td className="py-2.5">
                    <span className="text-emerald-600 font-semibold">{r.presentDays} Present</span> &bull;{" "}
                    <span className="text-blue-600">{r.approvedLeaveDays} Leave</span> &bull;{" "}
                    <span className="text-red-600 font-semibold">{r.lwpDays} LWP / Absent</span>
                  </td>
                </tr>
              ))}
              {dailyRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No staff members found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Staff Leave Applications */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Staff Leave Applications ({leaves.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {leaves.map((l) => (
            <div key={l.id} className="p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-sm">
                  {l.staffName} — {l.leaveType} ({l.fromDate} to {l.toDate}, {l.days} day(s))
                </div>
                <div className="text-xs text-slate-500">Reason: {l.reason || "—"}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    l.status === "APPROVED"
                      ? "success"
                      : l.status === "REJECTED"
                      ? "danger"
                      : "warning"
                  }
                >
                  {l.status}
                </Badge>
                {l.status === "PENDING" && (
                  <>
                    <Input
                      placeholder="Rejection reason (if rejecting)"
                      value={rejectReasons[l.id] ?? ""}
                      onChange={(e) =>
                        setRejectReasons((p) => ({ ...p, [l.id]: e.target.value }))
                      }
                      className="w-52 h-8 text-xs"
                    />
                    <Button size="sm" onClick={() => reviewLeave(l.id, "APPROVED")}>
                      <Check className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => reviewLeave(l.id, "REJECTED")}>
                      <X className="h-3.5 w-3.5" /> Reject (LWP)
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
          {leaves.length === 0 && (
            <p className="text-sm text-slate-500">No leave requests submitted yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
