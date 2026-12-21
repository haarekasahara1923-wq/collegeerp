"use client";

import React, { useEffect, useState } from "react";
import { Building2, Upload, Save, Trash2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

interface InstituteProfile {
  id: string;
  instituteCode: string;
  name: string;
  shortName: string;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  affiliationNumber: string | null;
  logoUrl: string | null;
}

export default function CollegeProfilePage() {
  const [institutes, setInstitutes] = useState<InstituteProfile[]>([]);
  const [selectedId, setSelectedId] = useState("");

  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [affiliationNumber, setAffiliationNumber] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  function populateForm(inst: InstituteProfile) {
    setName(inst.name ?? "");
    setShortName(inst.shortName ?? "");
    setAffiliationNumber(inst.affiliationNumber ?? "");
    setAddress(inst.address ?? "");
    setCity(inst.city ?? "");
    setStateName(inst.state ?? "");
    setPincode(inst.pincode ?? "");
    setEmail(inst.email ?? "");
    setPhone(inst.phone ?? "");
    setWebsite(inst.website ?? "");
    setLogoUrl(inst.logoUrl ?? null);
  }

  async function load(keepId?: string) {
    const res = await fetch("/api/admin/institutes");
    if (!res.ok) return;
    const d = await res.json();
    const list: InstituteProfile[] = d.institutes ?? [];
    setInstitutes(list);
    const targetId = keepId || selectedId || list[0]?.id || "";
    if (targetId) {
      setSelectedId(targetId);
      const found = list.find((i) => i.id === targetId);
      if (found) populateForm(found);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onSelectCollege(id: string) {
    setSelectedId(id);
    setMsg("");
    const found = institutes.find((i) => i.id === id);
    if (found) populateForm(found);
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    setMsg("");
    const res = await fetch("/api/admin/institutes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedId,
        name,
        shortName,
        affiliationNumber,
        address,
        city,
        state: stateName,
        pincode,
        email,
        phone,
        website,
        logoUrl,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setMsg("College Profile saved! It will appear on all generated PDFs and Student ID Cards.");
      await load(selectedId);
    } else {
      const err = await res.json().catch(() => ({}));
      setMsg(err.error || "Failed to save College Profile.");
    }
  }

  const fullAddress = [address, city, stateName, pincode].filter(Boolean).join(", ");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">College Profile &amp; Document Branding</h1>
          <p className="text-sm text-slate-500">
            Configure college-wise logo, registration number, address, email &amp; contact for all PDFs and ID Cards.
          </p>
        </div>
        {institutes.length > 0 && (
          <div className="w-72">
            <Label className="text-xs">Select College / Institute</Label>
            <Select
              value={selectedId}
              onChange={(e) => onSelectCollege(e.target.value)}
              className="mt-1"
            >
              {institutes.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.instituteCode})
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {/* Live Branding Header Preview */}
      <Card className="border-blue-200 dark:border-blue-900 bg-gradient-to-r from-slate-50 via-blue-50/60 to-slate-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Live PDF &amp; ID Card Branding Preview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4 p-4 rounded-xl bg-white dark:bg-slate-950 border shadow-sm">
            <div className="h-16 w-16 rounded-lg border bg-slate-50 dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="College Logo" className="h-full w-full object-contain p-1" />
              ) : (
                <Building2 className="h-8 w-8 text-slate-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-blue-900 dark:text-blue-200 truncate">
                {name || "Your College Name"}
              </h2>
              {affiliationNumber && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  Reg. / Affiliation No.: {affiliationNumber}
                </p>
              )}
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {fullAddress || "College Address, City, State, Pincode"}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {email ? `Email: ${email}` : "Email: —"} &nbsp;|&nbsp;{" "}
                {phone ? `Contact: ${phone}` : "Contact: —"}
                {website ? ` | ${website}` : ""}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Profile Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Edit College Details</CardTitle>
          <CardDescription>
            Upload your college logo directly from your device gallery (PNG/JPG).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            {/* Logo Gallery Upload */}
            <div className="flex flex-wrap items-center gap-4 p-4 rounded-lg border bg-slate-50/70 dark:bg-slate-900/40">
              <div className="h-20 w-20 rounded-xl border bg-white dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt="Logo Preview" className="h-full w-full object-contain p-1" />
                ) : (
                  <Building2 className="h-8 w-8 text-slate-400" />
                )}
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-semibold block">College Logo (Upload from Gallery)</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    Choose Image from Gallery
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  {logoUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setLogoUrl(null)}
                      className="text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove Logo
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  PNG or JPEG recommended for crisp rendering on PDFs &amp; Student ID Cards.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <Label>College Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required className="mt-1" />
              </div>
              <div>
                <Label>Short Name / Code</Label>
                <Input value={shortName} onChange={(e) => setShortName(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Reg. No. / Affiliation No.</Label>
                <Input
                  placeholder="e.g. REG/2026/00123"
                  value={affiliationNumber}
                  onChange={(e) => setAffiliationNumber(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Mail ID</Label>
                <Input
                  type="email"
                  placeholder="info@college.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Contact No.</Label>
                <Input
                  placeholder="+91 9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-3">
                <Label>College Address</Label>
                <Input
                  placeholder="Campus Road, Near ..."
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>City</Label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>State</Label>
                <Input value={stateName} onChange={(e) => setStateName(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Pincode</Label>
                <Input value={pincode} onChange={(e) => setPincode(e.target.value)} className="mt-1" />
              </div>
              <div className="sm:col-span-3">
                <Label>Website (Optional)</Label>
                <Input
                  placeholder="https://www.college.edu"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" disabled={saving || !selectedId}>
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save College Profile"}
              </Button>
              {msg && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" /> {msg}
                </span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
