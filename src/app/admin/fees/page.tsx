"use client";

import React, { useEffect, useState } from "react";
import { IndianRupee, Plus, Receipt, CreditCard, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";

interface StudentOpt { id: string; fullName: string; enrollmentNumber: string }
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
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [demands, setDemands] = useState<Demand[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  const [studentId, setStudentId] = useState("");
  const [amountRupees, setAmountRupees] = useState("45000");
  const [waiverRupees, setWaiverRupees] = useState("0");
  const [scholarshipRupees, setScholarshipRupees] = useState("0");
  const [previousDuesRupees, setPreviousDuesRupees] = useState("0");
  const [installmentsCount, setInstallmentsCount] = useState("2");
  const [payMode, setPayMode] = useState("UPI");
  const [customPayAmounts, setCustomPayAmounts] = useState<Record<string, string>>({});

  async function load() {
    const res = await fetch("/api/fees");
    if (!res.ok) return;
    const d = await res.json();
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

  async function createDemand(e: React.FormEvent) {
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

  async function recordPayment(demandId: string, defaultAmountPaise: number) {
    const customVal = customPayAmounts[demandId];
    const payPaise = customVal ? toPaise(customVal) : defaultAmountPaise;
    if (payPaise <= 0) return;

    await fetch("/api/fees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECORD_PAYMENT",
        demandId,
        amountPaise: payPaise,
        mode: payMode,
      }),
    });
    await load();
  }

  const studentMap = new Map(students.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Fee Management, Installments &amp; Fee Ledger</h1>
          <p className="text-sm text-slate-500">
            Manage net fees, installments, Dual-Copy A4 Receipts (Office + Student Copy), and real-time Fee Ledger.
          </p>
        </div>
        {studentId && (
          <a href={`/api/fees/ledger?studentId=${studentId}`}>
            <Button variant="outline">
              <FileText className="h-4 w-4" /> Download Selected Student Ledger PDF
            </Button>
          </a>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" /> Generate Fee Demand (with Installments)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createDemand} className="grid sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <Label>Student</Label>
              <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-1">
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.enrollmentNumber})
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
              <Select value={installmentsCount} onChange={(e) => setInstallmentsCount(e.target.value)} className="mt-1">
                <option value="1">1 (Full)</option>
                <option value="2">2 Installments</option>
                <option value="3">3 Installments</option>
                <option value="4">4 Installments</option>
              </Select>
            </div>
            <div>
              <Label>Default Pay Mode</Label>
              <Select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="mt-1">
                <option value="UPI">UPI</option>
                <option value="RAZORPAY">Razorpay</option>
                <option value="NEFT">NEFT</option>
                <option value="CASH">Cash</option>
              </Select>
            </div>
            <div className="sm:col-span-4">
              <Button type="submit">
                <IndianRupee className="h-4 w-4" /> Create Demand &amp; Ledger Entry
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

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
                  <th className="py-2">Deposit Installment</th>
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

      {/* Real-Time Fee Ledger */}
      <Card>
        <CardHeader><CardTitle className="text-base">Real-Time Student Fee Ledger ({ledger.length})</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Student</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Debit (Payable)</th>
                <th className="py-2 pr-3">Credit (Paid)</th>
                <th className="py-2 pr-3">Balance</th>
                <th className="py-2">Narration</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {ledger.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-3 font-medium">
                    {studentMap.get(l.studentId)?.fullName ?? "Student"}
                  </td>
                  <td className="py-2 pr-3 font-mono">{l.entryType}</td>
                  <td className="py-2 pr-3">{formatPaise(l.debitPaise)}</td>
                  <td className="py-2 pr-3 text-emerald-600">{formatPaise(l.creditPaise)}</td>
                  <td className="py-2 pr-3 font-semibold">{formatPaise(l.runningBalancePaise)}</td>
                  <td className="py-2 text-slate-500">{l.narration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
