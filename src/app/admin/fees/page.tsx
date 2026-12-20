"use client";

import React, { useEffect, useState } from "react";
import { IndianRupee, Plus, Receipt, CreditCard } from "lucide-react";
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
  concessionPaise: number;
  paidAmountPaise: number;
  status: string;
}
interface Payment {
  id: string;
  receiptNumber: string;
  amountPaise: number;
  mode: string;
  status: string;
}

export default function FeesAdminPage() {
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [demands, setDemands] = useState<Demand[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [studentId, setStudentId] = useState("");
  const [amountRupees, setAmountRupees] = useState("45000");
  const [payMode, setPayMode] = useState("UPI");

  async function load() {
    const res = await fetch("/api/fees");
    if (!res.ok) return;
    const d = await res.json();
    setStudents(d.students ?? []);
    setDemands(d.demands ?? []);
    setPayments(d.payments ?? []);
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
      }),
    });
    await load();
  }

  async function recordPayment(demandId: string, balancePaise: number) {
    await fetch("/api/fees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECORD_PAYMENT",
        demandId,
        amountPaise: balancePaise,
        mode: payMode,
      }),
    });
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Fees, Razorpay &amp; Receipts</h1>
        <p className="text-sm text-slate-500">
          Generate student fee demands, collect payments (auto-posts GL + triggers consultant commission), and download QR receipts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" /> Generate Fee Demand
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createDemand} className="flex flex-wrap items-end gap-4">
            <div className="w-72">
              <Label>Student</Label>
              <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-1">
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.enrollmentNumber})
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-44">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div className="w-40">
              <Label>Default Mode</Label>
              <Select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="mt-1">
                <option value="UPI">UPI</option>
                <option value="RAZORPAY">Razorpay</option>
                <option value="NEFT">NEFT</option>
                <option value="CASH">Cash</option>
              </Select>
            </div>
            <Button type="submit">
              <IndianRupee className="h-4 w-4" /> Create Demand
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Fee Demands ({demands.length})</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Sem</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Collect</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {demands.map((d) => {
                  const due = Math.max(0, d.totalAmountPaise - d.concessionPaise - d.paidAmountPaise);
                  return (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3">Sem {d.semesterNumber}</td>
                      <td className="py-2.5 pr-3">{formatPaise(d.totalAmountPaise)}</td>
                      <td className="py-2.5 pr-3">{formatPaise(d.paidAmountPaise)}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={d.status === "PAID" ? "success" : "warning"}>{d.status}</Badge>
                      </td>
                      <td className="py-2.5">
                        {due > 0 && (
                          <Button size="sm" variant="outline" onClick={() => recordPayment(d.id, due)}>
                            <CreditCard className="h-3.5 w-3.5" /> Pay {formatPaise(due)}
                          </Button>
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
          <CardHeader><CardTitle className="text-base">Recent Receipts ({payments.length})</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Receipt No</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Mode</th>
                  <th className="py-2">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs">{p.receiptNumber}</td>
                    <td className="py-2.5 pr-3">{formatPaise(p.amountPaise)}</td>
                    <td className="py-2.5 pr-3 text-xs">{p.mode}</td>
                    <td className="py-2.5">
                      <a href={`/api/fees/receipt/${p.id}`}>
                        <Button size="sm" variant="ghost">
                          <Receipt className="h-3.5 w-3.5" /> Download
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
