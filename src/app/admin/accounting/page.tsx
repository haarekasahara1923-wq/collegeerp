"use client";

import React, { useEffect, useState } from "react";
import { Scale, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";

interface AccountOpt { id: string; code: string; name: string; accountGroup: string }
interface TrialRow {
  accountId: string;
  code: string;
  name: string;
  accountGroup: string;
  debitPaise: number;
  creditPaise: number;
}

export default function AccountingPage() {
  const [accounts, setAccounts] = useState<AccountOpt[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialRow[]>([]);
  const [totalDebit, setTotalDebit] = useState(0);
  const [totalCredit, setTotalCredit] = useState(0);
  const [difference, setDifference] = useState(0);

  const [voucherType, setVoucherType] = useState<"RECEIPT" | "PAYMENT" | "JOURNAL" | "CONTRA">("JOURNAL");
  const [debitId, setDebitId] = useState("");
  const [creditId, setCreditId] = useState("");
  const [amountRupees, setAmountRupees] = useState("1000");
  const [narration, setNarration] = useState("");

  async function load() {
    const res = await fetch("/api/accounting");
    if (!res.ok) return;
    const d = await res.json();
    setAccounts(d.accounts ?? []);
    setTrialBalance(d.trialBalance ?? []);
    setTotalDebit(d.totalDebitPaise ?? 0);
    setTotalCredit(d.totalCreditPaise ?? 0);
    setDifference(d.differencePaise ?? 0);
    if (!debitId && d.accounts?.[0]) setDebitId(d.accounts[0].id);
    if (!creditId && d.accounts?.[1]) setCreditId(d.accounts[1].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function postVoucher(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/accounting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        voucherType,
        debitAccountId: debitId,
        creditAccountId: creditId,
        amountPaise: toPaise(amountRupees),
        narration,
      }),
    });
    setNarration("");
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">College Accounting &amp; General Ledger</h1>
          <p className="text-sm text-slate-500">
            Indian Chart of Accounts, Double-Entry Vouchers, and live Trial Balance.
          </p>
        </div>
        <Badge variant={difference === 0 ? "success" : "danger"}>
          Trial Balance Difference: {formatPaise(difference)}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" /> Post Balanced Voucher
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={postVoucher} className="grid sm:grid-cols-5 gap-3 items-end">
            <div>
              <Label>Type</Label>
              <Select
                value={voucherType}
                onChange={(e) => setVoucherType(e.target.value as typeof voucherType)}
                className="mt-1"
              >
                <option value="RECEIPT">Receipt</option>
                <option value="PAYMENT">Payment</option>
                <option value="JOURNAL">Journal</option>
                <option value="CONTRA">Contra</option>
              </Select>
            </div>
            <div>
              <Label>Debit Account</Label>
              <Select value={debitId} onChange={(e) => setDebitId(e.target.value)} className="mt-1">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Credit Account</Label>
              <Select value={creditId} onChange={(e) => setCreditId(e.target.value)} className="mt-1">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label>Narration</Label>
              <Input
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Voucher narration"
                required
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-5">
              <Button type="submit">Post Voucher</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="h-5 w-5" /> Trial Balance
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Account Name</th>
                <th className="py-2 pr-4">Group</th>
                <th className="py-2 pr-4 text-right">Debit</th>
                <th className="py-2 text-right">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {trialBalance.map((r) => (
                <tr key={r.accountId}>
                  <td className="py-2.5 pr-4 font-mono text-xs">{r.code}</td>
                  <td className="py-2.5 pr-4 font-medium">{r.name}</td>
                  <td className="py-2.5 pr-4 text-xs">{r.accountGroup}</td>
                  <td className="py-2.5 pr-4 text-right">{formatPaise(r.debitPaise)}</td>
                  <td className="py-2.5 text-right">{formatPaise(r.creditPaise)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 font-bold">
              <tr>
                <td colSpan={3} className="py-2.5">Total</td>
                <td className="py-2.5 text-right">{formatPaise(totalDebit)}</td>
                <td className="py-2.5 text-right">{formatPaise(totalCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
