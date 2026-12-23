"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Users, IndianRupee, Download, FileText, UserCheck, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";

interface Inst { id: string; name: string }
interface Emp {
  id: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  employeeType: string;
  basicPaise: number;
  status: string;
  loginEmail?: string | null;
  loginMobile?: string | null;
  hasPortalLogin?: boolean;
  dob?: string | null;
  isCommonStaff?: boolean;
  assignedCollegeName?: string;
  unadjustedAdvancePaise?: number;
}
interface SalaryAdvanceRow {
  id: string;
  employeeId: string;
  staffName: string;
  employeeCode: string;
  requestedAmountPaise: number;
  approvedAmountPaise: number;
  reason: string;
  monthYear: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason?: string | null;
  deductedInPayrollRunId?: string | null;
  createdAt: string;
}
interface PayrollRun {
  id: string;
  monthYear: string;
  totalGrossPaise: number;
  totalDeductionsPaise: number;
  totalNetPaise: number;
  status: string;
}
interface Payslip {
  id: string;
  employeeId: string;
  staffName?: string;
  employeeCode?: string;
  grossPaise: number;
  pfEmployeePaise: number;
  esiEmployeePaise: number;
  ptPaise: number;
  tds192Paise: number;
  lwpDeductionPaise?: number;
  advanceDeductedPaise?: number;
  netPayPaise: number;
}

export default function HrPayrollPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [advances, setAdvances] = useState<SalaryAdvanceRow[]>([]);
  const [editAdvanceRupees, setEditAdvanceRupees] = useState<Record<string, string>>({});
  const [rejectAdvReasons, setRejectAdvReasons] = useState<Record<string, string>>({});

  const [instId, setInstId] = useState("");
  const [isCommonStaff, setIsCommonStaff] = useState(false);
  const [fullName, setFullName] = useState("");
  const [designation, setDesignation] = useState("Assistant Professor");
  const [employeeType, setEmployeeType] = useState("TEACHING");
  const [basicRupees, setBasicRupees] = useState("40000");
  const [ifsc, setIfsc] = useState("SBIN0001234");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [dob, setDob] = useState("");
  const [staffMsg, setStaffMsg] = useState("");
  const [monthYear, setMonthYear] = useState("DEC-2026");

  async function load() {
    const res = await fetch("/api/hr");
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setEmployees(d.employees ?? []);
    setRuns(d.payrollRuns ?? []);
    setPayslips(d.payslips ?? []);
    const advList: SalaryAdvanceRow[] = d.salaryAdvances ?? [];
    setAdvances(advList);
    const amtMap: Record<string, string> = {};
    for (const a of advList) {
      amtMap[a.id] = String(Math.round((a.approvedAmountPaise || a.requestedAmountPaise) / 100));
    }
    setEditAdvanceRupees(amtMap);
    if (!instId && d.institutes?.[0]) setInstId(d.institutes[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    setStaffMsg("");
    const basicPaise = toPaise(basicRupees);
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_EMPLOYEE",
        instituteId: isCommonStaff ? "COMMON" : instId,
        isCommonStaff,
        fullName,
        designation,
        employeeType,
        basicPaise,
        daPaise: Math.round(basicPaise * 0.4),
        hraPaise: Math.round(basicPaise * 0.2),
        ifscCode: ifsc,
        email,
        mobile,
        password,
        dob,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStaffMsg(err.error || "Failed to add staff");
      return;
    }
    const createdPwd = password.trim() || "Staff@123";
    setStaffMsg(
      email.trim() || mobile.trim()
        ? `Staff added with active Staff Portal login (Password: ${createdPwd}).`
        : "Staff added (no email/mobile provided for portal login)."
    );
    setFullName("");
    setEmail("");
    setMobile("");
    setPassword("");
    setDob("");
    await load();
  }

  async function updateStaffDob(emp: Emp) {
    const nextDob = window.prompt(`Enter Date of Birth (YYYY-MM-DD) for ${emp.fullName}:`, emp.dob || "");
    if (!nextDob) return;
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_STAFF_DOB",
        employeeId: emp.id,
        dob: nextDob,
      }),
    });
    if (res.ok) {
      setStaffMsg(`DOB updated for ${emp.fullName}.`);
      await load();
    }
  }

  async function reviewAdvance(adv: SalaryAdvanceRow, decision: "APPROVED" | "REJECTED") {
    const editedRupees = Number(editAdvanceRupees[adv.id] ?? adv.requestedAmountPaise / 100);
    const approvedAmountPaise = Math.max(0, Math.round(editedRupees * 100));
    await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "REVIEW_ADVANCE",
        advanceId: adv.id,
        decision,
        approvedAmountPaise,
        rejectionReason: rejectAdvReasons[adv.id] || "",
      }),
    });
    await load();
  }

  async function toggleStatus(emp: Emp) {
    const nextStatus = emp.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TOGGLE_EMPLOYEE_STATUS",
        employeeId: emp.id,
        status: nextStatus,
      }),
    });
    await load();
  }

  async function enableLogin(emp: Emp) {
    const loginEmail = window.prompt(`Enter Email for ${emp.fullName} (optional if Mobile given):`, "") ?? "";
    const loginMobile = window.prompt(`Enter Mobile No. for ${emp.fullName}:`, "") ?? "";
    if (!loginEmail.trim() && !loginMobile.trim()) return;
    const pwd = window.prompt("Set Portal Password (default: Staff@123):", "Staff@123") ?? "Staff@123";
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ENABLE_PORTAL_LOGIN",
        employeeId: emp.id,
        email: loginEmail,
        mobile: loginMobile,
        password: pwd,
      }),
    });
    if (res.ok) {
      setStaffMsg(`Portal login enabled for ${emp.fullName} (Password: ${pwd || "Staff@123"}).`);
      await load();
    }
  }

  async function runPayroll() {
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RUN_PAYROLL", monthYear }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "Failed to run payroll");
      return;
    }
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">HR &amp; Indian Statutory Payroll</h1>
          <p className="text-sm text-slate-500">
            Manage faculty/staff, compute PF/ESI/PT/TDS 192, generate payslips &amp; NEFT bank CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/staff-attendance">
            <Button variant="outline">
              <CalendarCheck className="h-4 w-4" /> Staff Attendance &amp; Leaves
            </Button>
          </Link>
          <Input value={monthYear} onChange={(e) => setMonthYear(e.target.value)} className="w-32" />
          <Button onClick={runPayroll}>
            <IndianRupee className="h-4 w-4" /> Run Payroll
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4" /> Add Staff / Employee (with Portal Login)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addEmployee} className="grid sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <Label>Assign College / Common Staff</Label>
              <div className="flex gap-2 mt-1">
                <Select
                  value={isCommonStaff ? "COMMON" : instId}
                  onChange={(e) => {
                    if (e.target.value === "COMMON") {
                      setIsCommonStaff(true);
                    } else {
                      setIsCommonStaff(false);
                      setInstId(e.target.value);
                    }
                  }}
                  className="flex-1"
                >
                  {institutes.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                  <option value="COMMON">Common Staff (All Colleges)</option>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant={isCommonStaff ? "default" : "outline"}
                  onClick={() => setIsCommonStaff((v) => !v)}
                >
                  Common Staff
                </Button>
              </div>
            </div>
            <div>
              <Label>Full Name</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Designation</Label>
              <Input value={designation} onChange={(e) => setDesignation(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Staff Type</Label>
              <Select value={employeeType} onChange={(e) => setEmployeeType(e.target.value)} className="mt-1">
                <option value="TEACHING">Teaching</option>
                <option value="NON_TEACHING">Non-Teaching</option>
              </Select>
            </div>
            <div>
              <Label>Basic Pay (₹)</Label>
              <Input type="number" value={basicRupees} onChange={(e) => setBasicRupees(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Bank IFSC</Label>
              <Input value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} className="mt-1 font-mono" />
            </div>
            <div>
              <Label>Login Email (for Staff Portal)</Label>
              <Input type="email" placeholder="staff@college.edu" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Login Mobile No.</Label>
              <Input placeholder="9876543210" value={mobile} onChange={(e) => setMobile(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Portal Password (default: Staff@123)</Label>
              <Input type="text" placeholder="Staff@123" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Date of Birth (for Birthday Card)</Label>
              <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="mt-1" />
            </div>
            <div className="sm:col-span-2 flex items-center gap-3">
              <Button type="submit" size="sm">Add Staff &amp; Enable Login</Button>
              {staffMsg && <span className="text-xs text-emerald-600 font-medium">{staffMsg}</span>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCheck className="h-4 w-4" /> Staff Directory ({employees.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Emp Code</th>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">College / Mapping</th>
                <th className="py-2 pr-3">Designation</th>
                <th className="py-2 pr-3">Basic Pay</th>
                <th className="py-2 pr-3">Approved Advance</th>
                <th className="py-2 pr-3">Portal Login</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {employees.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 pr-3 font-mono">{e.employeeCode}</td>
                  <td className="py-2 pr-3 font-medium">{e.fullName}</td>
                  <td className="py-2 pr-3">
                    <Badge variant={e.isCommonStaff ? "default" : "secondary"}>
                      {e.assignedCollegeName || "College"}
                    </Badge>
                  </td>
                  <td className="py-2 pr-3">{e.designation} ({e.employeeType})</td>
                  <td className="py-2 pr-3">{formatPaise(e.basicPaise)}</td>
                  <td className="py-2 pr-3">
                    {(e.unadjustedAdvancePaise ?? 0) > 0 ? (
                      <Badge variant="warning">{formatPaise(e.unadjustedAdvancePaise ?? 0)}</Badge>
                    ) : (
                      <span className="text-slate-400">₹0.00</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    {e.hasPortalLogin ? (
                      <div className="space-y-0.5">
                        <div className="text-emerald-600 font-medium">
                          {e.loginEmail || e.loginMobile}
                        </div>
                        <button
                          type="button"
                          onClick={() => updateStaffDob(e)}
                          className="text-[10px] text-blue-600 underline"
                        >
                          {e.dob ? `DOB: ${e.dob}` : "+ Set DOB"}
                        </button>
                      </div>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => enableLogin(e)}>
                        Enable Login
                      </Button>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <Badge variant={e.status === "ACTIVE" ? "success" : "danger"}>{e.status}</Badge>
                  </td>
                  <td className="py-2">
                    <Button size="sm" variant="ghost" onClick={() => toggleStatus(e)}>
                      {e.status === "ACTIVE" ? "Deactivate" : "Activate"}
                    </Button>
                  </td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-4 text-center text-slate-500">
                    No staff added yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Salary Advance Requests (Edit / Approve / Reject) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Salary Advance Requests ({advances.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {advances.map((a) => (
            <div
              key={a.id}
              className="p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-semibold text-sm">
                  {a.staffName} ({a.employeeCode}) — Requested: {formatPaise(a.requestedAmountPaise)}{" "}
                  <span className="text-slate-400">({a.monthYear})</span>
                </div>
                <div className="text-slate-500">Reason: {a.reason}</div>
                {a.status === "APPROVED" && (
                  <div className="text-emerald-600 font-medium mt-0.5">
                    Approved: {formatPaise(a.approvedAmountPaise)}{" "}
                    {a.deductedInPayrollRunId
                      ? "(Deducted in Month-End Payroll)"
                      : "(Will be deducted from next Payroll / Salary Ledger)"}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
                {a.status === "PENDING" && (
                  <>
                    <div className="flex items-center gap-1">
                      <span className="text-slate-500">Approve ₹:</span>
                      <Input
                        type="number"
                        value={editAdvanceRupees[a.id] ?? ""}
                        onChange={(e) =>
                          setEditAdvanceRupees((p) => ({ ...p, [a.id]: e.target.value }))
                        }
                        className="w-24 h-8 text-xs"
                      />
                    </div>
                    <Input
                      placeholder="Rejection reason"
                      value={rejectAdvReasons[a.id] ?? ""}
                      onChange={(e) =>
                        setRejectAdvReasons((p) => ({ ...p, [a.id]: e.target.value }))
                      }
                      className="w-40 h-8 text-xs"
                    />
                    <Button size="sm" onClick={() => reviewAdvance(a, "APPROVED")}>
                      Approve
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => reviewAdvance(a, "REJECTED")}>
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
          {advances.length === 0 && (
            <p className="text-xs text-slate-500">No salary advance requests submitted yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Payroll Runs ({runs.length})</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Month</th>
                  <th className="py-2 pr-3">Gross</th>
                  <th className="py-2 pr-3">Net Pay</th>
                  <th className="py-2">NEFT File</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 font-medium">{r.monthYear}</td>
                    <td className="py-2 pr-3">{formatPaise(r.totalGrossPaise)}</td>
                    <td className="py-2 pr-3 font-semibold">{formatPaise(r.totalNetPaise)}</td>
                    <td className="py-2">
                      <a href={`/api/hr?neftCsvRunId=${r.id}`}>
                        <Button size="sm" variant="outline">
                          <Download className="h-3.5 w-3.5" /> NEFT CSV
                        </Button>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Payslips ({payslips.length}) &bull; Employees ({employees.length})</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Staff</th>
                  <th className="py-2 pr-3">Gross</th>
                  <th className="py-2 pr-3">Stat+LWP</th>
                  <th className="py-2 pr-3">Advance Ded.</th>
                  <th className="py-2 pr-3">Remaining Net</th>
                  <th className="py-2">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payslips.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 font-medium text-xs">{s.staffName || "Staff"}</td>
                    <td className="py-2 pr-3">{formatPaise(s.grossPaise)}</td>
                    <td className="py-2 pr-3 text-xs">
                      {formatPaise(
                        s.pfEmployeePaise +
                          s.esiEmployeePaise +
                          s.ptPaise +
                          (s.lwpDeductionPaise ?? 0)
                      )}
                    </td>
                    <td className="py-2 pr-3 text-xs text-amber-600">
                      {formatPaise(s.advanceDeductedPaise ?? 0)}
                    </td>
                    <td className="py-2 pr-3 font-semibold">
                      <Badge variant="success">{formatPaise(s.netPayPaise)}</Badge>
                    </td>
                    <td className="py-2">
                      <a href={`/api/hr/payslip/${s.id}`}>
                        <Button size="sm" variant="ghost">
                          <FileText className="h-3.5 w-3.5" /> Payslip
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
    </div>
  );
}
