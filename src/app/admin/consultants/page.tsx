"use client";

import React, { useEffect, useState } from "react";
import { Briefcase, Plus, IndianRupee, FileText, Search, Users, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPaise, toPaise } from "@/lib/utils";

interface Consultant {
  id: string;
  name: string;
  firmName: string | null;
  phone: string;
  email: string | null;
  pan: string | null;
  referralCode: string;
  status: string;
}

interface Plan {
  id: string;
  name: string;
  basis: string;
  triggerEvent: string;
  flatAmountPaise: number;
  rateBps: number;
  tds194hRateBps: number;
}

interface LedgerEntry {
  id: string;
  consultantId: string;
  entryType: string;
  amountPaise: number;
  runningBalancePaise: number;
  status: string;
  narration: string;
}

interface StudentRef {
  id: string;
  fullName: string;
  enrollmentNumber: string;
  mobile: string;
  programId: string;
  consultantId: string | null;
  lifecycleStatus: string;
}

interface Prog {
  id: string;
  name: string;
}

export default function ConsultantsAdminPage() {
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [students, setStudents] = useState<StudentRef[]>([]);
  const [programs, setPrograms] = useState<Prog[]>([]);

  // New Consultant
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [firmName, setFirmName] = useState("");
  const [pan, setPan] = useState("");

  // New Plan
  const [planName, setPlanName] = useState("Standard First-Installment Plan");
  const [basis, setBasis] = useState<"FIXED" | "PCT_TUITION" | "PCT_TOTAL" | "PCT_COLLECTED">("FIXED");
  const [flatRupees, setFlatRupees] = useState("5000");

  // Accrual / Payout
  const [selConsultantId, setSelConsultantId] = useState("");
  const [selPlanId, setSelPlanId] = useState("");
  const [utr, setUtr] = useState("");

  // Consultant Directory Search & Selection
  const [searchName, setSearchName] = useState("");
  const [searchMobile, setSearchMobile] = useState("");
  const [activeConsultant, setActiveConsultant] = useState<Consultant | null>(null);

  // Commission Ledger Filter ("" = All Consultants)
  const [ledgerConsultantFilter, setLedgerConsultantFilter] = useState("");

  async function load() {
    const res = await fetch("/api/consultants");
    if (!res.ok) return;
    const d = await res.json();
    setConsultants(d.consultants ?? []);
    setPlans(d.plans ?? []);
    setLedger(d.ledger ?? []);
    setStudents(d.students ?? []);
    setPrograms(d.programs ?? []);
    if (!selConsultantId && d.consultants?.[0]) setSelConsultantId(d.consultants[0].id);
    if (!selPlanId && d.plans?.[0]) setSelPlanId(d.plans[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addConsultant(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/consultants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_CONSULTANT", name, phone, firmName, pan }),
    });
    setName("");
    setPhone("");
    setFirmName("");
    setPan("");
    await load();
  }

  async function approveConsultant(consultantId: string) {
    await fetch("/api/consultants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "APPROVE_CONSULTANT", consultantId }),
    });
    await load();
  }

  async function addPlan(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/consultants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_PLAN",
        name: planName,
        basis,
        flatAmountPaise: toPaise(flatRupees),
        rateBps: basis === "FIXED" ? 0 : 1000,
      }),
    });
    await load();
  }

  async function triggerSampleAccrual() {
    if (!selConsultantId || !selPlanId) return;
    await fetch("/api/consultants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ACCRUE_COMMISSION",
        consultantId: selConsultantId,
        planId: selPlanId,
        narration: "First installment fee paid — commission accrued",
      }),
    });
    await load();
  }

  async function processPayout() {
    if (!selConsultantId || !utr) {
      alert("Select consultant and enter UTR reference.");
      return;
    }
    const res = await fetch("/api/consultants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_PAYOUT_BATCH",
        consultantId: selConsultantId,
        periodLabel: "Current Cycle",
        paymentMode: "NEFT",
        utrNumber: utr,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "Payout failed");
      return;
    }
    setUtr("");
    await load();
  }

  const progMap = new Map(programs.map((p) => [p.id, p.name]));
  const consultantMap = new Map(consultants.map((c) => [c.id, c]));

  const filteredConsultants = consultants.filter((c) => {
    if (searchName.trim() && !c.name.toLowerCase().includes(searchName.trim().toLowerCase())) {
      return false;
    }
    if (searchMobile.trim() && !c.phone.includes(searchMobile.trim())) {
      return false;
    }
    return true;
  });

  const activeConsultantStudents = activeConsultant
    ? students.filter((s) => s.consultantId === activeConsultant.id)
    : [];

  const filteredLedger = ledgerConsultantFilter
    ? ledger.filter((e) => e.consultantId === ledgerConsultantFilter)
    : ledger;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Consultants &amp; Commissions</h1>
        <p className="text-sm text-slate-500">
          Search consultants, click any consultant name to view program-wise referred students, manage commission plans &amp; download ledgers.
        </p>
      </div>

      {/* Add Consultant & Commission Plan */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Briefcase className="h-4 w-4" /> Register Consultant
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={addConsultant} className="grid sm:grid-cols-2 gap-3">
              <Input placeholder="Consultant Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input placeholder="10-digit Mobile" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              <Input placeholder="Firm / Agency Name" value={firmName} onChange={(e) => setFirmName(e.target.value)} />
              <Input placeholder="PAN Number" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} />
              <div className="sm:col-span-2">
                <Button type="submit" size="sm">
                  <Plus className="h-4 w-4" /> Add Consultant
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <IndianRupee className="h-4 w-4" /> Create Commission Plan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={addPlan} className="grid sm:grid-cols-2 gap-3">
              <Input value={planName} onChange={(e) => setPlanName(e.target.value)} required />
              <Select value={basis} onChange={(e) => setBasis(e.target.value as typeof basis)}>
                <option value="FIXED">Fixed ₹ per Admission</option>
                <option value="PCT_TUITION">% of Tuition Fee (10%)</option>
                <option value="PCT_COLLECTED">% of Fee Collected (10%)</option>
              </Select>
              <div>
                <Label className="text-xs">Amount (₹) if Fixed</Label>
                <Input value={flatRupees} onChange={(e) => setFlatRupees(e.target.value)} />
              </div>
              <div className="flex items-end">
                <Button type="submit" size="sm" className="w-full">
                  Save Plan
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Consultants Directory List with Name & Reg. Mobile Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4" /> Consultants List ({filteredConsultants.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <div>
              <Label className="text-xs">Search by Consultant Name</Label>
              <Input
                placeholder="Type consultant name..."
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Search by Reg. Mobile No.</Label>
              <Input
                placeholder="Type mobile number..."
                value={searchMobile}
                onChange={(e) => setSearchMobile(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => { setSearchName(""); setSearchMobile(""); }}>
                <Search className="h-4 w-4" /> Reset Filters
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Consultant Name (Click to view students)</th>
                  <th className="py-2 pr-4">Reg. Mobile</th>
                  <th className="py-2 pr-4">Referral Code</th>
                  <th className="py-2 pr-4">Referred Students</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredConsultants.map((c) => {
                  const refCount = students.filter((s) => s.consultantId === c.id).length;
                  return (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-4">
                        <button
                          type="button"
                          onClick={() => setActiveConsultant(c)}
                          className="text-blue-600 hover:underline font-semibold text-left"
                        >
                          {c.name}
                        </button>
                        {c.firmName && <div className="text-xs text-slate-500">{c.firmName}</div>}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{c.phone}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{c.referralCode}</td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="default">{refCount} Students</Badge>
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={c.status === "ACTIVE" ? "success" : "warning"}>{c.status}</Badge>
                      </td>
                      <td className="py-2.5 flex flex-wrap gap-1.5">
                        {c.status === "PENDING_APPROVAL" && (
                          <Button size="sm" onClick={() => approveConsultant(c.id)}>
                            <CheckCircle className="h-3.5 w-3.5" /> Approve
                          </Button>
                        )}
                        <a href={`/api/consultants/payout-statement?consultantId=${c.id}`}>
                          <Button size="sm" variant="outline">
                            <FileText className="h-3.5 w-3.5" /> Ledger PDF
                          </Button>
                        </a>
                      </td>
                    </tr>
                  );
                })}
                {filteredConsultants.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No consultants match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Clicked Consultant -> Program-wise Referred Students */}
      {activeConsultant && (
        <Card className="border-blue-300 dark:border-blue-800">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Students Referred by {activeConsultant.name} ({activeConsultant.phone}) — Program-wise ({activeConsultantStudents.length})
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={() => setActiveConsultant(null)}>
              Close
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Program / Course</th>
                  <th className="py-2 pr-3">Enrollment No.</th>
                  <th className="py-2 pr-3">Student Name</th>
                  <th className="py-2 pr-3">Mobile</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {activeConsultantStudents.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 font-semibold">{progMap.get(s.programId) ?? "Program"}</td>
                    <td className="py-2 pr-3 font-mono">{s.enrollmentNumber}</td>
                    <td className="py-2 pr-3">{s.fullName}</td>
                    <td className="py-2 pr-3 font-mono">{s.mobile}</td>
                    <td className="py-2"><Badge variant="success">{s.lifecycleStatus}</Badge></td>
                  </tr>
                ))}
                {activeConsultantStudents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-500">
                      No students referred by this consultant yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Accrual & Payout Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quick Accrual &amp; TDS 194H Payout Batch</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <Label className="text-xs">Consultant</Label>
            <Select value={selConsultantId} onChange={(e) => setSelConsultantId(e.target.value)}>
              {consultants.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.referralCode})
                </option>
              ))}
            </Select>
          </div>
          <div className="w-56">
            <Label className="text-xs">Plan</Label>
            <Select value={selPlanId} onChange={(e) => setSelPlanId(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="outline" onClick={triggerSampleAccrual}>
            Trigger Accrual
          </Button>
          <Input
            placeholder="UTR Reference"
            value={utr}
            onChange={(e) => setUtr(e.target.value)}
            className="w-40"
          />
          <Button onClick={processPayout}>Pay Balance (TDS 5%)</Button>
        </CardContent>
      </Card>

      {/* Immutable Commission Ledger with Particular / All Consultants Filter & PDF Downloads */}
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <CardTitle>Commission Ledger ({filteredLedger.length})</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={ledgerConsultantFilter}
              onChange={(e) => setLedgerConsultantFilter(e.target.value)}
              className="w-60"
            >
              <option value="">All Consultants</option>
              {consultants.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </Select>
            {ledgerConsultantFilter && (
              <a href={`/api/consultants/payout-statement?consultantId=${ledgerConsultantFilter}`}>
                <Button size="sm" variant="outline">
                  <FileText className="h-3.5 w-3.5" /> Download Selected Consultant PDF
                </Button>
              </a>
            )}
            <a href="/api/consultants/payout-statement?scope=all">
              <Button size="sm">
                <FileText className="h-3.5 w-3.5" /> Download All Consultants Ledger PDF
              </Button>
            </a>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Consultant</th>
                <th className="py-2 pr-4">Entry Type</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Running Balance</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Narration</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredLedger.map((e) => (
                <tr key={e.id}>
                  <td className="py-2.5 pr-4 font-medium">
                    {consultantMap.get(e.consultantId)?.name ?? "Consultant"}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs">{e.entryType}</td>
                  <td className="py-2.5 pr-4 font-medium">{formatPaise(e.amountPaise)}</td>
                  <td className="py-2.5 pr-4">{formatPaise(e.runningBalancePaise)}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={e.status === "PAID" ? "success" : "warning"}>{e.status}</Badge>
                  </td>
                  <td className="py-2.5 text-xs text-slate-500">{e.narration}</td>
                </tr>
              ))}
              {filteredLedger.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No commission ledger entries yet.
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
