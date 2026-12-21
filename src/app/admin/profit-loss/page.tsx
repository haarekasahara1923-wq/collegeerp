"use client";

import React, { useEffect, useState } from "react";
import { Download, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise } from "@/lib/utils";

interface PnLSummary {
  totalFeeIncomePaise: number;
  totalCommissionExpensePaise: number;
  totalSalaryExpensePaise: number;
  totalOperatingExpensesPaise: number;
  totalIncomePaise: number;
  totalExpensePaise: number;
  netProfitPaise: number;
  headWiseExpenses: Array<{ headName: string; amountPaise: number }>;
}

interface CollegeLedgerRow {
  date: string;
  source: string;
  narration: string;
  creditPaise: number;
  debitPaise: number;
}

export default function ProfitLossPage() {
  const [summary, setSummary] = useState<PnLSummary | null>(null);
  const [ledger, setLedger] = useState<CollegeLedgerRow[]>([]);

  useEffect(() => {
    fetch("/api/accounting/profit-loss")
      .then((r) => r.json())
      .then((d) => {
        setSummary(d.summary ?? null);
        setLedger(d.collegeLedger ?? []);
      });
  }, []);

  if (!summary) {
    return <div className="p-6 text-sm text-slate-500">Loading Profit &amp; Loss Account...</div>;
  }

  const isProfit = summary.netProfitPaise >= 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Profit &amp; Loss Account &amp; College Ledger</h1>
          <p className="text-sm text-slate-500">
            Consolidated from Fee Ledger, Commission Ledger, Salary Ledger, and College Expenses.
          </p>
        </div>
        <a href="/api/accounting/profit-loss?format=pdf">
          <Button>
            <Download className="h-4 w-4" /> Download P&amp;L + College Ledger PDF
          </Button>
        </a>
      </div>

      {/* KPI Summary */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Total Income (Fee Ledger)</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-600">
            {formatPaise(summary.totalIncomePaise)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Total Expenses (Comm. + Salary + Exp.)</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-red-600">
            {formatPaise(summary.totalExpensePaise)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">{isProfit ? "Net Profit / Surplus" : "Net Loss / Deficit"}</CardTitle></CardHeader>
          <CardContent className={`text-2xl font-bold ${isProfit ? "text-emerald-600" : "text-red-600"}`}>
            {formatPaise(Math.abs(summary.netProfitPaise))}
          </CardContent>
        </Card>
      </div>

      {/* Profit & Loss Statement */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4" /> Profit &amp; Loss Account (Income &amp; Expenditure)
          </CardTitle>
        </CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-6 text-sm">
          <div className="border rounded-lg p-4 space-y-2">
            <h3 className="font-bold text-emerald-700 dark:text-emerald-400 border-b pb-1">INCOME (CREDIT)</h3>
            <div className="flex justify-between py-1">
              <span>Fee Ledger (Student Fee Collections)</span>
              <strong>{formatPaise(summary.totalFeeIncomePaise)}</strong>
            </div>
            <div className="flex justify-between pt-2 border-t font-bold">
              <span>Total Income</span>
              <span className="text-emerald-600">{formatPaise(summary.totalIncomePaise)}</span>
            </div>
          </div>

          <div className="border rounded-lg p-4 space-y-2">
            <h3 className="font-bold text-red-700 dark:text-red-400 border-b pb-1">EXPENSES (DEBIT)</h3>
            <div className="flex justify-between py-1">
              <span>Commission Ledger (Consultants)</span>
              <strong>{formatPaise(summary.totalCommissionExpensePaise)}</strong>
            </div>
            <div className="flex justify-between py-1">
              <span>Salary Ledger (Staff Payroll)</span>
              <strong>{formatPaise(summary.totalSalaryExpensePaise)}</strong>
            </div>
            {summary.headWiseExpenses.map((h) => (
              <div key={h.headName} className="flex justify-between py-1 text-slate-600 dark:text-slate-300">
                <span>Expense — {h.headName}</span>
                <span>{formatPaise(h.amountPaise)}</span>
              </div>
            ))}
            <div className="flex justify-between pt-2 border-t font-bold">
              <span>Total Expenses</span>
              <span className="text-red-600">{formatPaise(summary.totalExpensePaise)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Consolidated College Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Consolidated College Ledger ({ledger.length} entries)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Source Ledger</th>
                <th className="py-2 pr-3">Income (Credit)</th>
                <th className="py-2 pr-3">Expense (Debit)</th>
                <th className="py-2">Narration</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {ledger.map((row, idx) => (
                <tr key={idx}>
                  <td className="py-2 pr-3">{row.date}</td>
                  <td className="py-2 pr-3">
                    <Badge variant={row.creditPaise > 0 ? "success" : "secondary"}>{row.source}</Badge>
                  </td>
                  <td className="py-2 pr-3 text-emerald-600 font-medium">
                    {row.creditPaise > 0 ? formatPaise(row.creditPaise) : "—"}
                  </td>
                  <td className="py-2 pr-3 text-red-600 font-medium">
                    {row.debitPaise > 0 ? formatPaise(row.debitPaise) : "—"}
                  </td>
                  <td className="py-2 text-slate-500">{row.narration}</td>
                </tr>
              ))}
              {ledger.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No ledger entries yet.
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
