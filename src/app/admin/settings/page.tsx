"use client";

import React, { useEffect, useState } from "react";
import { Download, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function SettingsPage() {
  const [gradingScaleType, setGradingScaleType] = useState("10_POINT_UGC");
  const [receiptFormat, setReceiptFormat] = useState("{INST}/{FY}/{SEQ}");
  const [enrollmentFormat, setEnrollmentFormat] = useState("{INST}/{YY}/{SEQ}");
  const [razorpayLinkedId, setRazorpayLinkedId] = useState("");
  const [tdsRateBps, setTdsRateBps] = useState(500);
  const [pfRateBps, setPfRateBps] = useState(1200);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setGradingScaleType(d.settings.gradingScaleType ?? "10_POINT_UGC");
          setReceiptFormat(d.settings.receiptNumberFormat ?? "{INST}/{FY}/{SEQ}");
          setEnrollmentFormat(d.settings.enrollmentNumberFormat ?? "{INST}/{YY}/{SEQ}");
          setRazorpayLinkedId(d.settings.razorpayLinkedAccountId ?? "");
          const stat = d.settings.statutoryConfig ?? {};
          if (stat.tds194hRateBps) setTdsRateBps(Number(stat.tds194hRateBps));
          if (stat.pfEmployeeRateBps) setPfRateBps(Number(stat.pfEmployeeRateBps));
        }
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg("");
    const res = await fetch("/api/admin/overview", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_SETTINGS",
        gradingScaleType,
        receiptNumberFormat: receiptFormat,
        enrollmentNumberFormat: enrollmentFormat,
        razorpayLinkedAccountId: razorpayLinkedId,
        statutoryConfig: {
          tds194hRateBps: Number(tdsRateBps),
          pfEmployeeRateBps: Number(pfRateBps),
        },
      }),
    });
    if (res.ok) setSavedMsg("Settings saved successfully.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Institution Settings &amp; Data Export</h1>
          <p className="text-sm text-slate-500">
            Configure grading scales, numbering formats, Razorpay Route, and statutory rates.
          </p>
        </div>
        <a href="/api/admin/export">
          <Button variant="outline">
            <Download className="h-4 w-4" /> Export Full Tenant Data (JSON)
          </Button>
        </a>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Academic, Payment &amp; Statutory Configuration</CardTitle>
          <CardDescription>All statutory values are admin-editable per tenant.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>Grading Scale</Label>
              <Select
                value={gradingScaleType}
                onChange={(e) => setGradingScaleType(e.target.value)}
                className="mt-1"
              >
                <option value="10_POINT_UGC">10-Point UGC / CBCS (O, A+, A, B+, B, C, P, F)</option>
                <option value="PERCENTAGE">Percentage / Division</option>
              </Select>
            </div>
            <div>
              <Label>Razorpay Route Linked Account ID</Label>
              <Input
                value={razorpayLinkedId}
                onChange={(e) => setRazorpayLinkedId(e.target.value)}
                placeholder="acc_XXXXXXXXXXXXXX"
                className="mt-1 font-mono"
              />
            </div>
            <div>
              <Label>Fee Receipt Number Format</Label>
              <Input
                value={receiptFormat}
                onChange={(e) => setReceiptFormat(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>
            <div>
              <Label>Enrollment Number Format</Label>
              <Input
                value={enrollmentFormat}
                onChange={(e) => setEnrollmentFormat(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>
            <div>
              <Label>TDS u/s 194H Rate (bps, 500 = 5%)</Label>
              <Input
                type="number"
                value={tdsRateBps}
                onChange={(e) => setTdsRateBps(Number(e.target.value))}
                className="mt-1"
              />
            </div>
            <div>
              <Label>EPF Employee Rate (bps, 1200 = 12%)</Label>
              <Input
                type="number"
                value={pfRateBps}
                onChange={(e) => setPfRateBps(Number(e.target.value))}
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2 flex items-center gap-3">
              <Button type="submit">
                <Save className="h-4 w-4" /> Save Settings
              </Button>
              {savedMsg && <span className="text-sm text-emerald-600">{savedMsg}</span>}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
