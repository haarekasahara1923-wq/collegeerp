"use client";

import React, { useEffect, useState } from "react";
import { LogIn, LogOut, CalendarPlus, FileText, Download, MapPin, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise } from "@/lib/utils";
import { BirthdayWishCard } from "@/components/ui/birthday-wish-card";
import { useSession } from "next-auth/react";

interface AttRecord {
  id: string;
  attendanceDate: string;
  inTime: string | null;
  outTime: string | null;
  status: string;
}

interface LeaveRow {
  id: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string | null;
  status: string;
  rejectionReason: string | null;
}

interface SalaryRow {
  id: string;
  monthYear: string;
  grossPaise: number;
  pfEmployeePaise: number;
  esiEmployeePaise: number;
  ptPaise: number;
  tds192Paise: number;
  lwpDays: number;
  lwpDeductionPaise: number;
  advanceDeductedPaise?: number;
  netPayPaise: number;
}
interface SalaryAdvanceRow {
  id: string;
  requestedAmountPaise: number;
  approvedAmountPaise: number;
  reason: string;
  monthYear: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason?: string | null;
  deductedInPayrollRunId?: string | null;
  createdAt: string;
}

interface BirthdayInfo {
  isToday: boolean;
  todayStr?: string;
  recipientName?: string;
  subDetail?: string;
  branding?: {
    name: string;
    logoUrl: string | null;
    addressLine: string;
    regNo: string;
    email: string;
    phone: string;
  };
}

export default function StaffDashboardPage() {
  const { data: session } = useSession();
  const [today, setToday] = useState("");
  const [todayAtt, setTodayAtt] = useState<AttRecord | null>(null);
  const [recentAtt, setRecentAtt] = useState<AttRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [salaryLedger, setSalaryLedger] = useState<SalaryRow[]>([]);
  const [advances, setAdvances] = useState<SalaryAdvanceRow[]>([]);
  const [unadjustedAdvancePaise, setUnadjustedAdvancePaise] = useState(0);
  const [advRupees, setAdvRupees] = useState("5000");
  const [advReason, setAdvReason] = useState("");
  const [advMonth, setAdvMonth] = useState("DEC-2026");
  const [advMsg, setAdvMsg] = useState("");
  const [birthday, setBirthday] = useState<BirthdayInfo | null>(null);
  const [punchMsg, setPunchMsg] = useState("");
  const [punching, setPunching] = useState(false);
  const [geoPopup, setGeoPopup] = useState<{ title: string; message: string; detail?: string } | null>(
    null
  );

  // Leave form
  const [leaveType, setLeaveType] = useState<"CL" | "EL" | "ML" | "DL" | "LWP">("CL");
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [days, setDays] = useState("1");
  const [reason, setReason] = useState("");

  async function load() {
    const res = await fetch("/api/staff/portal");
    if (!res.ok) return;
    const d = await res.json();
    setToday(d.today ?? "");
    setTodayAtt(d.todayAttendance ?? null);
    setRecentAtt(d.recentAttendance ?? []);
    setLeaves(d.leaves ?? []);
    setSalaryLedger(d.salaryLedger ?? []);
    setAdvances(d.advances ?? []);
    setUnadjustedAdvancePaise(d.unadjustedAdvancePaise ?? 0);
    setBirthday(d.birthday ?? null);
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000); // Real-time refresh for leave approvals/rejections
    return () => clearInterval(timer);
  }, []);

  function getCurrentCoords(): Promise<{ latitude: number; longitude: number }> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("GPS / Geolocation is not supported on this device."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          }),
        () => reject(new Error("Unable to read GPS location. Please allow Location access on your phone.")),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }

  async function handlePunch(action: "PUNCH_IN" | "PUNCH_OUT") {
    setPunchMsg("");
    setPunching(true);
    let coords: { latitude?: number; longitude?: number } = {};
    try {
      coords = await getCurrentCoords();
    } catch {
      // Proceed; if college geofence is configured, server will return LOCATION_REQUIRED
    }

    const res = await fetch("/api/staff/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...coords }),
    });
    setPunching(false);
    const d = await res.json();
    if (!res.ok) {
      if (d.code === "OUTSIDE_PREMISE" || d.code === "LOCATION_REQUIRED") {
        setGeoPopup({
          title: "Outside College Premise",
          message: d.error || "You are not in the College premise, unable to In/out.",
          detail:
            d.distanceMeters != null
              ? `Current distance from college campus: ${d.distanceMeters}m (Allowed: ${d.allowedRadiusMeters}m)`
              : undefined,
        });
      } else {
        setPunchMsg(d.error || "Action failed");
      }
      return;
    }
    setPunchMsg(action === "PUNCH_IN" ? "Clocked IN successfully!" : "Clocked OUT successfully!");
    await load();
  }

  async function applyLeave(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/staff/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "APPLY_LEAVE",
        leaveType,
        fromDate,
        toDate,
        days: Number(days || 1),
        reason,
      }),
    });
    if (res.ok) {
      setReason("");
      await load();
    }
  }

  async function requestAdvance(e: React.FormEvent) {
    e.preventDefault();
    setAdvMsg("");
    const amountPaise = Math.round(Number(advRupees || 0) * 100);
    if (amountPaise < 100) return;
    const res = await fetch("/api/staff/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "REQUEST_ADVANCE",
        amountPaise,
        reason: advReason,
        monthYear: advMonth,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setAdvMsg(d.error || "Failed to submit advance request");
      return;
    }
    setAdvReason("");
    setAdvMsg("Salary advance request sent to Super Admin / HR!");
    await load();
  }

  const formatTime = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Staff Portal</h1>
          <p className="text-sm text-slate-500">
            Daily College IN/OUT Attendance, Leave Requests (Real-time status), and Salary Ledger.
          </p>
        </div>
        <a href="/api/staff/portal?format=salary_pdf">
          <Button variant="outline">
            <Download className="h-4 w-4" /> Download My Salary Ledger PDF
          </Button>
        </a>
      </div>

      {birthday?.isToday && birthday.branding && birthday.todayStr && (
        <BirthdayWishCard
          userId={session?.user?.id || "staff"}
          todayStr={birthday.todayStr}
          recipientName={birthday.recipientName || session?.user?.fullName || "Staff Member"}
          roleLabel="Dear Staff Member"
          subDetail={birthday.subDetail}
          branding={birthday.branding}
        />
      )}

      {/* Daily IN / OUT Punch Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Today&apos;s College Attendance ({today || new Date().toISOString().slice(0, 10)})
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-6 text-sm">
            <div>
              <span className="text-slate-500">IN Time:</span>{" "}
              <strong className="text-emerald-600">{formatTime(todayAtt?.inTime ?? null)}</strong>
            </div>
            <div>
              <span className="text-slate-500">OUT Time:</span>{" "}
              <strong className="text-blue-600">{formatTime(todayAtt?.outTime ?? null)}</strong>
            </div>
            <div>
              <span className="text-slate-500">Status:</span>{" "}
              <Badge variant={todayAtt ? "success" : "warning"}>
                {todayAtt?.status ?? "NOT CLOCKED IN"}
              </Badge>
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={() => handlePunch("PUNCH_IN")}
              disabled={punching || Boolean(todayAtt?.inTime)}
            >
              <LogIn className="h-4 w-4" /> {punching ? "Verifying GPS..." : "Clock IN (Arrival)"}
            </Button>
            <Button
              variant="outline"
              onClick={() => handlePunch("PUNCH_OUT")}
              disabled={punching || !todayAtt?.inTime || Boolean(todayAtt?.outTime)}
            >
              <LogOut className="h-4 w-4" /> {punching ? "Verifying GPS..." : "Clock OUT (Departure)"}
            </Button>
          </div>
          {punchMsg && <div className="w-full text-xs text-emerald-600">{punchMsg}</div>}
        </CardContent>
      </Card>

      {/* Geofence Alert Pop-up */}
      {geoPopup && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="h-10 w-10 rounded-full bg-red-50 dark:bg-red-950 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">{geoPopup.title}</h3>
                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> College Campus Geofence Check
                </p>
              </div>
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {geoPopup.message}
            </p>
            {geoPopup.detail && (
              <p className="text-xs text-slate-500">{geoPopup.detail}</p>
            )}
            <div className="flex justify-end">
              <Button onClick={() => setGeoPopup(null)}>OK</Button>
            </div>
          </div>
        </div>
      )}

      {/* Apply for Leave & Real-Time Leave Status */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarPlus className="h-4 w-4" /> Apply for Leave
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={applyLeave} className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Leave Type</Label>
                <Select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as typeof leaveType)}
                  className="mt-1"
                >
                  <option value="CL">Casual Leave (CL)</option>
                  <option value="EL">Earned Leave (EL)</option>
                  <option value="ML">Medical Leave (ML)</option>
                  <option value="DL">Duty Leave (DL)</option>
                  <option value="LWP">Leave Without Pay (LWP)</option>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Number of Days</Label>
                <Input type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} required className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">From Date</Label>
                <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} required className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">To Date</Label>
                <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} required className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Reason for Leave *</Label>
                <Input
                  placeholder="Enter detailed reason..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" size="sm">Submit Leave Application</Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">My Leave Applications (Real-Time Status)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs max-h-72 overflow-y-auto">
            {leaves.map((l) => (
              <div key={l.id} className="p-2.5 rounded border flex justify-between items-start gap-2">
                <div>
                  <div className="font-semibold">
                    {l.leaveType} ({l.fromDate} to {l.toDate} • {l.days}d)
                  </div>
                  <div className="text-slate-500">Reason: {l.reason}</div>
                  {l.status === "REJECTED" && l.rejectionReason && (
                    <div className="text-red-600 mt-0.5">
                      Rejected: {l.rejectionReason} (Counted as LWP if absent)
                    </div>
                  )}
                </div>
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
              </div>
            ))}
            {leaves.length === 0 && <p className="text-slate-500">No leave applications submitted.</p>}
          </CardContent>
        </Card>
      </div>

      {/* Salary Advance Request & Real-Time Status Notification */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Request Salary Advance (Partial Payment)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={requestAdvance} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Advance Amount (₹)</Label>
                  <Input
                    type="number"
                    min="1"
                    value={advRupees}
                    onChange={(e) => setAdvRupees(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Month</Label>
                  <Input
                    value={advMonth}
                    onChange={(e) => setAdvMonth(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Reason</Label>
                <Input
                  placeholder="Personal / Medical / Emergency..."
                  value={advReason}
                  onChange={(e) => setAdvReason(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div className="flex items-center gap-3">
                <Button type="submit" size="sm">Submit Advance Request</Button>
                {advMsg && <span className="text-xs text-emerald-600">{advMsg}</span>}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Salary Advance Notifications ({advances.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {advances.map((a) => (
              <div key={a.id} className="p-2.5 rounded border flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">
                    Requested: {formatPaise(a.requestedAmountPaise)} ({a.monthYear})
                  </div>
                  <div className="text-slate-500">Reason: {a.reason}</div>
                  {a.status === "APPROVED" && (
                    <div className="text-emerald-600 font-medium mt-0.5">
                      Approved Amount: {formatPaise(a.approvedAmountPaise)} — Will be deducted from salary ledger
                    </div>
                  )}
                  {a.status === "REJECTED" && (
                    <div className="text-red-600 mt-0.5">
                      Rejected: {a.rejectionReason || "Not approved"}
                    </div>
                  )}
                </div>
                <Badge
                  variant={
                    a.status === "APPROVED"
                      ? "success"
                      : a.status === "REJECTED"
                      ? "danger"
                      : "warning"
                  }
                >
                  {a.status}
                </Badge>
              </div>
            ))}
            {advances.length === 0 && (
              <p className="text-slate-500">No salary advance requests yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* My Salary Ledger */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">My Salary Ledger ({salaryLedger.length})</CardTitle>
            {unadjustedAdvancePaise > 0 && (
              <p className="text-xs text-amber-600 font-medium mt-0.5">
                Pending Advance to be deducted at month-end: {formatPaise(unadjustedAdvancePaise)}
              </p>
            )}
          </div>
          <a href="/api/staff/portal?format=salary_pdf">
            <Button size="sm" variant="outline">
              <FileText className="h-3.5 w-3.5" /> Download Salary Ledger PDF
            </Button>
          </a>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Month</th>
                <th className="py-2 pr-3">Gross</th>
                <th className="py-2 pr-3">PF+ESI+PT+TDS</th>
                <th className="py-2 pr-3">LWP Days / Ded.</th>
                <th className="py-2 pr-3">Advance Ded.</th>
                <th className="py-2 pr-3">Remaining Net Salary</th>
                <th className="py-2">Payslip PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {salaryLedger.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-3 font-semibold">{s.monthYear}</td>
                  <td className="py-2 pr-3">{formatPaise(s.grossPaise)}</td>
                  <td className="py-2 pr-3">
                    {formatPaise(s.pfEmployeePaise + s.esiEmployeePaise + s.ptPaise + s.tds192Paise)}
                  </td>
                  <td className="py-2 pr-3 text-red-600">
                    {s.lwpDays}d ({formatPaise(s.lwpDeductionPaise)})
                  </td>
                  <td className="py-2 pr-3 text-amber-600">
                    {formatPaise(s.advanceDeductedPaise ?? 0)}
                  </td>
                  <td className="py-2 pr-3 font-bold text-emerald-600">{formatPaise(s.netPayPaise)}</td>
                  <td className="py-2">
                    <a href={`/api/hr/payslip/${s.id}`}>
                      <Button size="sm" variant="ghost">Payslip</Button>
                    </a>
                  </td>
                </tr>
              ))}
              {salaryLedger.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-4 text-center text-slate-500">
                    No salary slips generated yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Recent Attendance Log */}
      <Card>
        <CardHeader><CardTitle className="text-base">My Recent Attendance Log</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">IN Time</th>
                <th className="py-2 pr-3">OUT Time</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {recentAtt.map((a) => (
                <tr key={a.id}>
                  <td className="py-2 pr-3 font-mono">{a.attendanceDate}</td>
                  <td className="py-2 pr-3">{formatTime(a.inTime)}</td>
                  <td className="py-2 pr-3">{formatTime(a.outTime)}</td>
                  <td className="py-2">
                    <Badge variant={a.status === "PRESENT" || a.status === "APPROVED_LEAVE" ? "success" : "danger"}>
                      {a.status}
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
