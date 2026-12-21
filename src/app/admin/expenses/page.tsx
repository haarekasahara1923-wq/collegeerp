"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Receipt, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";

interface ExpenseHead {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

interface ExpenseRow {
  id: string;
  expenseHeadId: string;
  amountPaise: number;
  paymentMode: string;
  expenseDate: string;
  narration: string;
}

interface Inst {
  id: string;
  name: string;
}

export default function ExpensesPage() {
  const [heads, setHeads] = useState<ExpenseHead[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [institutes, setInstitutes] = useState<Inst[]>([]);

  // Create Head
  const [headCode, setHeadCode] = useState("");
  const [headName, setHeadName] = useState("");
  const [headDesc, setHeadDesc] = useState("");

  // Record Expense
  const [instituteId, setInstituteId] = useState("");
  const [expenseHeadId, setExpenseHeadId] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState("");

  async function load() {
    const res = await fetch("/api/expenses");
    if (!res.ok) return;
    const d = await res.json();
    setHeads(d.expenseHeads ?? []);
    setExpenses(d.expenses ?? []);
    setInstitutes(d.institutes ?? []);
    if (!expenseHeadId && d.expenseHeads?.[0]) setExpenseHeadId(d.expenseHeads[0].id);
    if (!instituteId && d.institutes?.[0]) setInstituteId(d.institutes[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createHead(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_HEAD",
        code: headCode,
        name: headName,
        description: headDesc,
      }),
    });
    if (res.ok) {
      setHeadCode("");
      setHeadName("");
      setHeadDesc("");
      await load();
    }
  }

  async function createExpense(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_EXPENSE",
        instituteId: instituteId || undefined,
        expenseHeadId,
        amountPaise: toPaise(amountRupees),
        paymentMode,
        expenseDate,
        narration,
      }),
    });
    if (res.ok) {
      setAmountRupees("");
      setNarration("");
      await load();
    }
  }

  const headMap = new Map(heads.map((h) => [h.id, h.name]));
  const totalExpensesPaise = expenses.reduce((s, ex) => s + ex.amountPaise, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">College Expenses &amp; Expense Heads</h1>
          <p className="text-sm text-slate-500">
            Create Expense Heads, record college expenses (auto-posted to College Ledger &amp; Profit &amp; Loss A/c).
          </p>
        </div>
        <Link href="/admin/profit-loss">
          <Button variant="outline">View Profit &amp; Loss A/c &amp; College Ledger</Button>
        </Link>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4" /> Create Expense Head
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createHead} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Head Code</Label>
                  <Input
                    placeholder="e.g. ELEC"
                    value={headCode}
                    onChange={(e) => setHeadCode(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Expense Head Name</Label>
                  <Input
                    placeholder="e.g. Electricity & Power"
                    value={headName}
                    onChange={(e) => setHeadName(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
              </div>
              <Input
                placeholder="Description (Optional)"
                value={headDesc}
                onChange={(e) => setHeadDesc(e.target.value)}
              />
              <Button type="submit" size="sm">Save Expense Head</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="h-4 w-4" /> Record College Expense
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createExpense} className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Expense Head *</Label>
                <Select
                  value={expenseHeadId}
                  onChange={(e) => setExpenseHeadId(e.target.value)}
                  required
                  className="mt-1"
                >
                  <option value="">Select Expense Head...</option>
                  {heads.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.code})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label className="text-xs">College / Institute</Label>
                <Select
                  value={instituteId}
                  onChange={(e) => setInstituteId(e.target.value)}
                  className="mt-1"
                >
                  <option value="">All / Central</option>
                  {institutes.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label className="text-xs">Amount (₹) *</Label>
                <Input
                  type="number"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Payment Mode</Label>
                <Select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="mt-1"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="NEFT">NEFT</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Expense Date *</Label>
                <Input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Narration / Details *</Label>
                <Input
                  placeholder="Bill no / description"
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" size="sm">
                  <Receipt className="h-4 w-4" /> Record Expense &amp; Post to Ledger
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recorded Expenses ({expenses.length})</CardTitle>
          <Badge variant="danger">Total Expenses: {formatPaise(totalExpensesPaise)}</Badge>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Expense Head</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Mode</th>
                <th className="py-2">Narration</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="py-2.5 pr-4">{ex.expenseDate}</td>
                  <td className="py-2.5 pr-4 font-semibold">
                    {headMap.get(ex.expenseHeadId) ?? "Expense"}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-red-600">
                    {formatPaise(ex.amountPaise)}
                  </td>
                  <td className="py-2.5 pr-4 text-xs">{ex.paymentMode}</td>
                  <td className="py-2.5 text-xs text-slate-500">{ex.narration}</td>
                </tr>
              ))}
              {expenses.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No expenses recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
