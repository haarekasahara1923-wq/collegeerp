"use client";

import React, { useEffect, useState } from "react";
import { IndianRupee, Plus, Receipt, CreditCard, FileText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";

interface Inst { id: string; name: string }
interface Prog { id: string; name: string; instituteId: string }
interface StudentOpt {
  id: string;
  fullName: string;
  enrollmentNumber: string;
  mobile: string;
  category?: string | null;
  instituteId: string;
  programId: string;
}
interface Demand {
  id: string;
  studentId: string;
  semesterNumber: number;
  totalAmountPaise: number;
  waiverPaise: number;
  scholarshipPaise: number;
  previousDuesPaise: number;
  concessionPaise: number;
  paidAmountPaise: number;
  installmentsCount: number;
  status: string;
}
interface Payment {
  id: string;
  receiptNumber: string;
  amountPaise: number;
  mode: string;
  status: string;
}
interface LedgerRow {
  id: string;
  studentId: string;
  entryType: string;
  debitPaise: number;
  creditPaise: number;
  runningBalancePaise: number;
  receiptNumber: string | null;
  narration: string;
}

export default function FeesAdminPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [demands, setDemands] = useState<Demand[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  // Create Demand / Instant Installment Deposit
  const [studentId, setStudentId] = useState("");
  const [amountRupees, setAmountRupees] = useState("45000");
  const [waiverRupees, setWaiverRupees] = useState("0");
  const [scholarshipRupees, setScholarshipRupees] = useState("0");
  const [previousDuesRupees, setPreviousDuesRupees] = useState("0");
  const [installmentsCount, setInstallmentsCount] = useState("1");
  const [instantDepositRupees, setInstantDepositRupees] = useState("22500");
  const [payMode, setPayMode] = useState("UPI");
  const [latestPayment, setLatestPayment] = useState<Payment | null>(null);
  const [customPayAmounts, setCustomPayAmounts] = useState<Record<string, string>>({});

  // Search & Ledger Filters
  const [filterInstId, setFilterInstId] = useState("");
  const [filterProgId, setFilterProgId] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [scholarshipOnly, setScholarshipOnly] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  async function load() {
    const res = await fetch("/api/fees");
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setPrograms(d.programs ?? []);
    setStudents(d.students ?? []);
    setDemands(d.demands ?? []);
    setPayments(d.payments ?? []);
    setLedger(d.ledger ?? []);
    if (!studentId && d.students?.[0]) setStudentId(d.students[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleInstallmentChange(val: string) {
    setInstallmentsCount(val);
    const net = Math.max(
      0,
      Number(amountRupees || 0) +
        Number(previousDuesRupees || 0) -
        Number(waiverRupees || 0) -
        Number(scholarshipRupees || 0)
    );
    const count = Math.max(1, Number(val || 1));
    setInstantDepositRupees(String(Math.round(net / count)));
  }

  async function createDemandOnly(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/fees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_DEMAND",
        studentId,
        semesterNumber: 1,
        totalAmountPaise: toPaise(amountRupees),
        waiverPaise: toPaise(waiverRupees),
        scholarshipPaise: toPaise(scholarshipRupees),
        previousDuesPaise: toPaise(previousDuesRupees),
        installmentsCount: Number(installmentsCount || 1),
      }),
    });
    await load();
  }

  async function depositInstantFee() {
    if (!studentId || Number(instantDepositRupees) <= 0) {
      alert("Select a student and enter a valid deposit amount.");
      return;
    }
    const res = await fetch("/api/fees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_AND_PAY",
        studentId,
        semesterNumber: 1,
        totalAmountPaise: toPaise(amountRupees),
        waiverPaise: toPaise(waiverRupees),
        scholarshipPaise: toPaise(scholarshipRupees),
        previousDuesPaise: toPaise(previousDuesRupees),
        installmentsCount: Number(installmentsCount || 1),
        depositAmountPaise: toPaise(instantDepositRupees),
        mode: payMode,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setLatestPayment(data.payment ?? null);
      await load();
    }
  }

  async function recordPayment(demandId: string, defaultAmountPaise: number) {
    const customVal = customPayAmounts[demandId];
    const payPaise = customVal ? toPaise(customVal) : defaultAmountPaise;
    if (payPaise <= 0) return;

    const res = await fetch("/api/fees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECORD_PAYMENT",
        demandId,
        amountPaise: payPaise,
        mode: payMode,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setLatestPayment(data.payment ?? null);
      await load();
    }
  }

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const progMap = new Map(programs.map((p) => [p.id, p]));

  // Aggregate fee/scholarship totals per student from demands
  const studentFeeAgg = new Map<
    string,
    { total: number; waiver: number; scholarship: number; paid: number; remaining: number }
  >();
  for (const d of demands) {
    const cur = studentFeeAgg.get(d.studentId) ?? {
      total: 0,
      waiver: 0,
      scholarship: 0,
      paid: 0,
      remaining: 0,
    };
    const net = Math.max(0, d.totalAmountPaise - d.concessionPaise);
    cur.total += d.totalAmountPaise;
    cur.waiver += d.waiverPaise;
    cur.scholarship += d.scholarshipPaise;
    cur.paid += d.paidAmountPaise;
    cur.remaining += Math.max(0, net - d.paidAmountPaise);
    studentFeeAgg.set(d.studentId, cur);
  }

  // Filtered students & ledger
  const baseCourseStudents = students.filter((s) => {
    if (filterInstId && s.instituteId !== filterInstId) return false;
    if (filterProgId && s.programId !== filterProgId) return false;
    return true;
  });

  const filteredStudents = baseCourseStudents.filter((s) => {
    const cat = (s.category || "GENERAL").toUpperCase();
    if (filterCategory === "SC_ST" && cat !== "SC" && cat !== "ST") return false;
    if (filterCategory && filterCategory !== "SC_ST" && cat !== filterCategory) return false;
    if (scholarshipOnly && (studentFeeAgg.get(s.id)?.scholarship ?? 0) <= 0) return false;
    if (appliedSearch.trim()) {
      const q = appliedSearch.trim().toLowerCase();
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.enrollmentNumber.toLowerCase().includes(q) ||
        s.mobile.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const scStCount = baseCourseStudents.filter((s) => {
    const c = (s.category || "").toUpperCase();
    return c === "SC" || c === "ST";
  }).length;
  const obcCount = baseCourseStudents.filter(
    (s) => (s.category || "").toUpperCase() === "OBC"
  ).length;
  const genCount = baseCourseStudents.filter(
    (s) => (s.category || "GENERAL").toUpperCase() === "GENERAL"
  ).length;
  const ewsCount = baseCourseStudents.filter(
    (s) => (s.category || "").toUpperCase() === "EWS"
  ).length;

  const filteredStudentIds = new Set(filteredStudents.map((s) => s.id));
  const filteredLedger = ledger.filter((l) => filteredStudentIds.has(l.studentId));

  const buildLedgerUrl = (scope: "STUDENT" | "COURSE" | "COLLEGE" | "CASTE_SUMMARY") => {
    const params = new URLSearchParams();
    if (filterInstId) params.set("instituteId", filterInstId);
    if ((scope === "COURSE" || scope === "CASTE_SUMMARY") && filterProgId) {
      params.set("programId", filterProgId);
    }
    if (scope === "CASTE_SUMMARY") {
      params.set("reportType", "summary");
      if (filterCategory) params.set("category", filterCategory);
      if (scholarshipOnly) params.set("scholarshipOnly", "true");
      if (appliedSearch.trim()) params.set("q", appliedSearch.trim());
    }
    if (scope === "STUDENT") {
      if (filteredStudents.length === 1) {
        params.set("studentId", filteredStudents[0].id);
      } else if (appliedSearch.trim()) {
        params.set("q", appliedSearch.trim());
      } else if (studentId) {
        params.set("studentId", studentId);
      }
    }
    return `/api/fees/ledger?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Fee Management</h1>
        <p className="text-sm text-slate-500">
          Installment fee collection, real-time Dual-Copy A4 Receipts (Office + Student Copy), and College/Course/Student Fee Ledgers.
        </p>
      </div>

      {/* Instant Receipt Banner */}
      {latestPayment && (
        <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <strong>Receipt Generated in Real-Time:</strong>{" "}
            <code className="font-mono">{latestPayment.receiptNumber}</code> &bull;{" "}
            {formatPaise(latestPayment.amountPaise)} ({latestPayment.mode})
          </div>
          <a href={`/api/fees/receipt/${latestPayment.id}`}>
            <Button size="sm">
              <Receipt className="h-4 w-4" /> Download Dual A4 Receipt (Office + Student Copy)
            </Button>
          </a>
        </div>
      )}

      {/* Demand + Instant Installment Deposit */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" /> Fee Demand &amp; Instant Installment Deposit
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createDemandOnly} className="space-y-4">
            <div className="grid sm:grid-cols-4 gap-3 items-end">
              <div className="sm:col-span-2">
                <Label>Student</Label>
                <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-1">
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.enrollmentNumber} • {s.mobile})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Course Fee (₹)</Label>
                <Input type="number" value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} required className="mt-1" />
              </div>
              <div>
                <Label>Previous Dues (₹)</Label>
                <Input type="number" value={previousDuesRupees} onChange={(e) => setPreviousDuesRupees(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Waiver (₹)</Label>
                <Input type="number" value={waiverRupees} onChange={(e) => setWaiverRupees(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Scholarship (₹)</Label>
                <Input type="number" value={scholarshipRupees} onChange={(e) => setScholarshipRupees(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Installments</Label>
                <Select
                  value={installmentsCount}
                  onChange={(e) => handleInstallmentChange(e.target.value)}
                  className="mt-1"
                >
                  <option value="1">1 Installment (Full)</option>
                  <option value="2">2 Installments</option>
                  <option value="3">3 Installments</option>
                  <option value="4">4 Installments</option>
                </Select>
              </div>
              <div>
                <Label>Payment Mode</Label>
                <Select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="mt-1">
                  <option value="UPI">UPI</option>
                  <option value="RAZORPAY">Razorpay</option>
                  <option value="NEFT">NEFT</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="DD">DD</option>
                </Select>
              </div>
            </div>

            {/* Always visible right below Installment selection */}
            <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <Label className="text-xs font-semibold">Deposit Fee Amount Now (₹)</Label>
                  <Input
                    type="number"
                    value={instantDepositRupees}
                    onChange={(e) => setInstantDepositRupees(e.target.value)}
                    className="mt-1 w-44 bg-white dark:bg-slate-900"
                  />
                </div>
                <Button type="button" onClick={depositInstantFee}>
                  <CreditCard className="h-4 w-4" /> Deposit Fee &amp; Generate Receipt
                </Button>
              </div>
              <Button type="submit" variant="outline">
                <IndianRupee className="h-4 w-4" /> Create Demand Only
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Demands & Receipts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Fee Demands &amp; Installments ({demands.length})</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-2">Student</th>
                  <th className="py-2 pr-2">Net Fee</th>
                  <th className="py-2 pr-2">Paid / Bal</th>
                  <th className="py-2 pr-2">Status</th>
                  <th className="py-2">Deposit</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {demands.map((d) => {
                  const netDue = Math.max(0, d.totalAmountPaise - d.concessionPaise);
                  const remaining = Math.max(0, netDue - d.paidAmountPaise);
                  const suggestedInstallment = Math.ceil(remaining / Math.max(1, d.installmentsCount));
                  const st = studentMap.get(d.studentId);
                  return (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-2 font-medium">
                        {st?.fullName ?? "Student"}
                        <div className="text-slate-400">Sem {d.semesterNumber} • {d.installmentsCount} Inst.</div>
                      </td>
                      <td className="py-2.5 pr-2">{formatPaise(netDue)}</td>
                      <td className="py-2.5 pr-2">
                        <div className="text-emerald-600">{formatPaise(d.paidAmountPaise)}</div>
                        <div className="text-amber-600">Bal: {formatPaise(remaining)}</div>
                      </td>
                      <td className="py-2.5 pr-2">
                        <Badge variant={d.status === "PAID" ? "success" : "warning"}>{d.status}</Badge>
                      </td>
                      <td className="py-2.5">
                        {remaining > 0 && (
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              placeholder={String(Math.round(suggestedInstallment / 100))}
                              value={customPayAmounts[d.id] ?? ""}
                              onChange={(e) =>
                                setCustomPayAmounts((p) => ({ ...p, [d.id]: e.target.value }))
                              }
                              className="w-24 h-8 text-xs"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => recordPayment(d.id, suggestedInstallment)}
                            >
                              <CreditCard className="h-3.5 w-3.5" /> Pay
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Receipts — Dual A4 (Office + Student Copy)</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Receipt No</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Mode</th>
                  <th className="py-2">A4 PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono">{p.receiptNumber}</td>
                    <td className="py-2.5 pr-3 font-semibold">{formatPaise(p.amountPaise)}</td>
                    <td className="py-2.5 pr-3">{p.mode}</td>
                    <td className="py-2.5">
                      <a href={`/api/fees/receipt/${p.id}`}>
                        <Button size="sm" variant="outline">
                          <Receipt className="h-3.5 w-3.5" /> Office + Student A4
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

      {/* Search & Filtered Fee Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Search &amp; Download Fee Ledger ({filteredLedger.length} entries)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-5 gap-3 items-end">
            <div>
              <Label className="text-xs">College / Institute</Label>
              <Select value={filterInstId} onChange={(e) => setFilterInstId(e.target.value)} className="mt-1">
                <option value="">All Colleges</option>
                {institutes.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label className="text-xs">Course / Program</Label>
              <Select value={filterProgId} onChange={(e) => setFilterProgId(e.target.value)} className="mt-1">
                <option value="">All Courses</option>
                {programs
                  .filter((p) => !filterInstId || p.instituteId === filterInstId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
              </Select>
            </div>
            <div>
              <Label className="text-xs">Caste / Category</Label>
              <Select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="mt-1">
                <option value="">All Categories</option>
                <option value="SC_ST">SC / ST (Combined)</option>
                <option value="SC">SC</option>
                <option value="ST">ST</option>
                <option value="OBC">OBC</option>
                <option value="GENERAL">General</option>
                <option value="EWS">EWS</option>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Enrollment / Name / Mobile</Label>
              <Input
                placeholder="Search name, enroll, mobile..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" onClick={() => setAppliedSearch(searchInput)}>
                <Search className="h-4 w-4" /> Search
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFilterInstId("");
                  setFilterProgId("");
                  setFilterCategory("");
                  setScholarshipOnly(false);
                  setSearchInput("");
                  setAppliedSearch("");
                }}
              >
                Reset
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={scholarshipOnly}
                onChange={(e) => setScholarshipOnly(e.target.checked)}
              />
              <span>Show Caste-wise Scholarship Recipients Only</span>
            </label>

            <div className="flex flex-wrap gap-2 text-xs">
              <button type="button" onClick={() => setFilterCategory("SC_ST")}>
                <Badge variant="default">SC / ST: {scStCount}</Badge>
              </button>
              <button type="button" onClick={() => setFilterCategory("OBC")}>
                <Badge variant="warning">OBC: {obcCount}</Badge>
              </button>
              <button type="button" onClick={() => setFilterCategory("GENERAL")}>
                <Badge variant="secondary">General: {genCount}</Badge>
              </button>
              <button type="button" onClick={() => setFilterCategory("EWS")}>
                <Badge variant="secondary">EWS: {ewsCount}</Badge>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a href={buildLedgerUrl("CASTE_SUMMARY")}>
              <Button size="sm" variant="default">
                <FileText className="h-3.5 w-3.5" /> Download Caste-wise Fee &amp; Scholarship List PDF
              </Button>
            </a>
            <a href={buildLedgerUrl("STUDENT")}>
              <Button size="sm" variant="outline">
                <FileText className="h-3.5 w-3.5" /> Download Student Ledger PDF
              </Button>
            </a>
            {filterProgId && (
              <a href={buildLedgerUrl("COURSE")}>
                <Button size="sm" variant="outline">
                  <FileText className="h-3.5 w-3.5" /> Download Course-wise Ledger PDF
                </Button>
              </a>
            )}
            <a href={buildLedgerUrl("COLLEGE")}>
              <Button size="sm" variant="outline">
                <FileText className="h-3.5 w-3.5" /> Download Full College Fee Ledger PDF
              </Button>
            </a>
          </div>

          {/* Caste-wise & Course-wise Student Fee Details Table */}
          <div className="overflow-x-auto border rounded-lg p-2">
            <div className="text-xs font-semibold mb-2 text-slate-600 dark:text-slate-300">
              Filtered Students Fee &amp; Scholarship Details ({filteredStudents.length} students)
            </div>
            <table className="w-full text-xs text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Student (Enroll / Mobile)</th>
                  <th className="py-2 pr-3">Course</th>
                  <th className="py-2 pr-3">Caste</th>
                  <th className="py-2 pr-3">Total Fee</th>
                  <th className="py-2 pr-3">Scholarship</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredStudents.map((s) => {
                  const agg = studentFeeAgg.get(s.id) ?? {
                    total: 0,
                    waiver: 0,
                    scholarship: 0,
                    paid: 0,
                    remaining: 0,
                  };
                  return (
                    <tr key={s.id}>
                      <td className="py-2 pr-3 font-medium">
                        {s.fullName}
                        <div className="text-slate-400 font-mono">{s.enrollmentNumber} &bull; {s.mobile}</div>
                      </td>
                      <td className="py-2 pr-3">{progMap.get(s.programId)?.name ?? "—"}</td>
                      <td className="py-2 pr-3"><Badge variant="secondary">{s.category || "GENERAL"}</Badge></td>
                      <td className="py-2 pr-3">{formatPaise(agg.total)}</td>
                      <td className="py-2 pr-3 text-blue-600 font-medium">{formatPaise(agg.scholarship)}</td>
                      <td className="py-2 pr-3 text-emerald-600">{formatPaise(agg.paid)}</td>
                      <td className="py-2 font-semibold text-amber-600">{formatPaise(agg.remaining)}</td>
                    </tr>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-slate-500">
                      No students match the selected Caste / Course / Search filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Student (Enroll / Mobile)</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Debit (Payable)</th>
                  <th className="py-2 pr-3">Credit (Paid)</th>
                  <th className="py-2 pr-3">Balance</th>
                  <th className="py-2">Narration</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredLedger.map((l) => {
                  const st = studentMap.get(l.studentId);
                  return (
                    <tr key={l.id}>
                      <td className="py-2 pr-3 font-medium">
                        {st?.fullName ?? "Student"}
                        <div className="text-slate-400 font-mono">
                          {st?.enrollmentNumber} &bull; {st?.mobile}
                        </div>
                      </td>
                      <td className="py-2 pr-3 font-mono">{l.entryType}</td>
                      <td className="py-2 pr-3">{formatPaise(l.debitPaise)}</td>
                      <td className="py-2 pr-3 text-emerald-600">{formatPaise(l.creditPaise)}</td>
                      <td className="py-2 pr-3 font-semibold">{formatPaise(l.runningBalancePaise)}</td>
                      <td className="py-2 text-slate-500">{l.narration}</td>
                    </tr>
                  );
                })}
                {filteredLedger.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No matching fee ledger entries found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
