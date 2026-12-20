"use client";

import React, { useEffect, useState } from "react";
import { Briefcase, Plus, IndianRupee, FileText } from "lucide-react";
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

export default function ConsultantsAdminPage() {
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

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

  async function load() {
    const res = await fetch("/api/consultants");
    if (!res.ok) return;
    const d = await res.json();
    setConsultants(d.consultants ?? []);
    setPlans(d.plans ?? []);
    setLedger(d.ledger ?? []);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Consultants &amp; Commission Engine</h1>
        <p className="text-sm text-slate-500">
          Admission partners, configurable commission plans, immutable double-entry ledger, clawbacks &amp; TDS 194H payouts.
        </p>
      </div>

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
          {selConsultantId && (
            <a href={`/api/consultants/payout-statement?consultantId=${selConsultantId}`}>
              <Button variant="secondary">
                <FileText className="h-4 w-4" /> Statement PDF
              </Button>
            </a>
          )}
        </CardContent>
      </Card>

      {/* Immutable Commission Ledger */}
      <Card>
        <CardHeader>
          <CardTitle>Immutable Commission Ledger ({ledger.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b text-slate-500">
              <tr>
                <th className="py-2 pr-4">Entry Type</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Running Balance</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Narration</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {ledger.map((e) => (
                <tr key={e.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs">{e.entryType}</td>
                  <td className="py-2.5 pr-4 font-medium">{formatPaise(e.amountPaise)}</td>
                  <td className="py-2.5 pr-4">{formatPaise(e.runningBalancePaise)}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={e.status === "PAID" ? "success" : "warning"}>{e.status}</Badge>
                  </td>
                  <td className="py-2.5 text-xs text-slate-500">{e.narration}</td>
                </tr>
              ))}
              {ledger.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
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
