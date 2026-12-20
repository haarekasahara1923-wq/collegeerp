"use client";

import React, { useEffect, useState } from "react";
import { Users, IndianRupee, Download, FileText } from "lucide-react";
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
  grossPaise: number;
  pfEmployeePaise: number;
  esiEmployeePaise: number;
  ptPaise: number;
  tds192Paise: number;
  netPayPaise: number;
}

export default function HrPayrollPage() {
  const [institutes, setInstitutes] = useState<Inst[]>([]);
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);

  const [instId, setInstId] = useState("");
  const [fullName, setFullName] = useState("");
  const [designation, setDesignation] = useState("Assistant Professor");
  const [basicRupees, setBasicRupees] = useState("40000");
  const [ifsc, setIfsc] = useState("SBIN0001234");
  const [monthYear, setMonthYear] = useState("DEC-2026");

  async function load() {
    const res = await fetch("/api/hr");
    if (!res.ok) return;
    const d = await res.json();
    setInstitutes(d.institutes ?? []);
    setEmployees(d.employees ?? []);
    setRuns(d.payrollRuns ?? []);
    setPayslips(d.payslips ?? []);
    if (!instId && d.institutes?.[0]) setInstId(d.institutes[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    const basicPaise = toPaise(basicRupees);
    await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_EMPLOYEE",
        instituteId: instId,
        fullName,
        designation,
        basicPaise,
        daPaise: Math.round(basicPaise * 0.4),
        hraPaise: Math.round(basicPaise * 0.2),
        ifscCode: ifsc,
      }),
    });
    setFullName("");
    await load();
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
        <div className="flex items-center gap-2">
          <Input value={monthYear} onChange={(e) => setMonthYear(e.target.value)} className="w-32" />
          <Button onClick={runPayroll}>
            <IndianRupee className="h-4 w-4" /> Run Payroll
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4" /> Add Employee
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addEmployee} className="grid sm:grid-cols-5 gap-3 items-end">
            <div>
              <Label>Institute</Label>
              <Select value={instId} onChange={(e) => setInstId(e.target.value)} className="mt-1">
                {institutes.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </Select>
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
              <Label>Basic Pay (₹)</Label>
              <Input type="number" value={basicRupees} onChange={(e) => setBasicRupees(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Bank IFSC</Label>
              <Input value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} className="mt-1 font-mono" />
            </div>
            <div className="sm:col-span-5">
              <Button type="submit" size="sm">Add Employee</Button>
            </div>
          </form>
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
                  <th className="py-2 pr-3">Gross</th>
                  <th className="py-2 pr-3">PF+ESI+PT</th>
                  <th className="py-2 pr-3">Net</th>
                  <th className="py-2">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payslips.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3">{formatPaise(s.grossPaise)}</td>
                    <td className="py-2 pr-3 text-xs">
                      {formatPaise(s.pfEmployeePaise + s.esiEmployeePaise + s.ptPaise)}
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
