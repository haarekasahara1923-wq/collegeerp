"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  GraduationCap,
  Building2,
  UserCheck,
  Users,
  Briefcase,
  CheckCircle2,
  Copy,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type SignupRole = "SUPER_ADMIN" | "STAFF" | "STUDENT" | "CONSULTANT";

interface InstituteInput {
  name: string;
  shortName: string;
  city: string;
  state: string;
  affiliationNumber: string;
  aisheCode: string;
}

function SignupContent() {
  const searchParams = useSearchParams();
  const initialCollege = searchParams.get("c") ?? "";

  const [role, setRole] = useState<SignupRole>(initialCollege ? "STUDENT" : "SUPER_ADMIN");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Super Admin 2-Step State
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draftToken, setDraftToken] = useState("");
  const [tenantType, setTenantType] = useState<"UNIVERSITY" | "COLLEGE_GROUP">("COLLEGE_GROUP");
  const [orgName, setOrgName] = useState("");
  const [affiliatingUniv, setAffiliatingUniv] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [officialPhone, setOfficialPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [adminFullName, setAdminFullName] = useState("");
  const [adminDesignation, setAdminDesignation] = useState("Director / Registrar");
  const [adminMobile, setAdminMobile] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [institutes, setInstitutes] = useState<InstituteInput[]>([
    { name: "", shortName: "", city: "", state: "", affiliationNumber: "", aisheCode: "" },
  ]);
  const [userIdType, setUserIdType] = useState<"EMAIL" | "MOBILE">("EMAIL");
  const [userIdValue, setUserIdValue] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [dpdpAccepted, setDpdpAccepted] = useState(false);
  const [createdCollege, setCreatedCollege] = useState<{
    collegeId: string;
    organisationName: string;
    institutes: Array<{ id: string; code: string; name: string }>;
  } | null>(null);

  // Member Signup State (Staff, Student/Parent, Consultant)
  const [memberCollegeId, setMemberCollegeId] = useState(initialCollege);
  const [lookupResult, setLookupResult] = useState<{
    collegeName: string;
    institutes: Array<{ id: string; instituteCode: string; name: string }>;
  } | null>(null);
  const [selectedInstId, setSelectedInstId] = useState("");
  const [memberPortal, setMemberPortal] = useState<"STAFF" | "STUDENT" | "GUARDIAN" | "CONSULTANT">("STAFF");
  const [memberName, setMemberName] = useState("");
  const [memberDeptOrProgram, setMemberDeptOrProgram] = useState("");
  const [memberExtraId, setMemberExtraId] = useState("");
  const [memberUserIdType, setMemberUserIdType] = useState<"EMAIL" | "MOBILE">("MOBILE");
  const [memberUserIdValue, setMemberUserIdValue] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [memberConfirmPassword, setMemberConfirmPassword] = useState("");
  const [memberDoneMsg, setMemberDoneMsg] = useState("");

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register-college/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantType,
          organisationName: orgName,
          affiliatingUniversityName: affiliatingUniv,
          officialEmail,
          officialPhone,
          gstin,
          adminFullName,
          adminDesignation,
          adminMobile,
          adminEmail,
          institutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Please check all fields.");
        setLoading(false);
        return;
      }
      setDraftToken(data.draftToken);
      setUserIdValue(userIdType === "EMAIL" ? adminEmail || officialEmail : adminMobile);
      setStep(2);
    } catch {
      setError("Network error. Please try again.");
    }
    setLoading(false);
  }

  async function handleStep2Submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register-college/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftToken,
          userIdType,
          userIdValue,
          password,
          confirmPassword,
          dpdpAccepted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        setLoading(false);
        return;
      }
      setCreatedCollege(data);
      setStep(3);
    } catch {
      setError("Network error. Please try again.");
    }
    setLoading(false);
  }

  async function handleCollegeLookup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const portalLookup = role === "STUDENT" ? "STUDENT" : role;
    const res = await fetch("/api/auth/lookup-college", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ collegeId: memberCollegeId, portal: portalLookup }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Invalid College ID");
      setLookupResult(null);
      setLoading(false);
      return;
    }
    setLookupResult(data);
    if (data.institutes?.[0]) setSelectedInstId(data.institutes[0].id);
    setMemberPortal(role === "STAFF" || role === "CONSULTANT" ? role : "STUDENT");
    setLoading(false);
  }

  async function handleMemberSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (memberPassword !== memberConfirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    const res = await fetch("/api/auth/register-member", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        collegeId: memberCollegeId,
        instituteId: selectedInstId,
        portal: memberPortal,
        fullName: memberName,
        userIdType: memberUserIdType,
        userIdValue: memberUserIdValue,
        password: memberPassword,
        confirmPassword: memberConfirmPassword,
        metadata: {
          departmentOrProgram: memberDeptOrProgram,
          referenceNumber: memberExtraId,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Sign-up failed");
      setLoading(false);
      return;
    }
    setMemberDoneMsg(data.message);
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-6">
          <Link href="/" className="inline-flex items-center gap-2 font-bold text-xl">
            <div className="h-9 w-9 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span>CollegeOS</span>
          </Link>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Create an account or register your University / College Group
          </p>
        </div>

        {/* Role Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
          {[
            { id: "SUPER_ADMIN" as SignupRole, label: "Register College", icon: <Building2 className="h-4 w-4" /> },
            { id: "STAFF" as SignupRole, label: "Staff", icon: <UserCheck className="h-4 w-4" /> },
            { id: "STUDENT" as SignupRole, label: "Student / Parent", icon: <Users className="h-4 w-4" /> },
            { id: "CONSULTANT" as SignupRole, label: "Consultant", icon: <Briefcase className="h-4 w-4" /> },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setRole(r.id);
                setError("");
                setMemberDoneMsg("");
              }}
              className={`p-3 rounded-lg border text-sm font-medium flex items-center justify-center gap-2 ${
                role === r.id
                  ? "border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              }`}
            >
              {r.icon}
              <span>{r.label}</span>
            </button>
          ))}
        </div>

        {role === "SUPER_ADMIN" ? (
          <Card>
            <CardHeader>
              <CardTitle>
                {step === 1 && "Step 1 of 2: College & Super Admin Details"}
                {step === 2 && "Step 2 of 2: Create Login Credentials"}
                {step === 3 && "College Registered Successfully"}
              </CardTitle>
              <CardDescription>
                {step === 1 && "Register your University or College Group (saved as draft for 7 days)."}
                {step === 2 && "Choose your User ID (email or mobile) and password. No OTP required."}
                {step === 3 && "Save your unique College ID and share it with your staff, students, and consultants."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {step === 1 && (
                <form onSubmit={handleStep1Submit} className="space-y-5">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <Label>Organisation Type</Label>
                      <Select
                        value={tenantType}
                        onChange={(e) => setTenantType(e.target.value as "UNIVERSITY" | "COLLEGE_GROUP")}
                        className="mt-1"
                      >
                        <option value="COLLEGE_GROUP">College Group / Trust (Multiple Colleges)</option>
                        <option value="UNIVERSITY">University (Constituent Schools/Campuses)</option>
                      </Select>
                    </div>
                    <div>
                      <Label>Organisation / University Name</Label>
                      <Input
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="e.g. Saraswati Vidya Group"
                        required
                        className="mt-1"
                      />
                    </div>
                    {tenantType === "COLLEGE_GROUP" && (
                      <div>
                        <Label>Affiliating University Name</Label>
                        <Input
                          value={affiliatingUniv}
                          onChange={(e) => setAffiliatingUniv(e.target.value)}
                          placeholder="e.g. RGPV / Mumbai University"
                          className="mt-1"
                        />
                      </div>
                    )}
                    <div>
                      <Label>Official Email</Label>
                      <Input
                        type="email"
                        value={officialEmail}
                        onChange={(e) => setOfficialEmail(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Official 10-digit Mobile</Label>
                      <Input
                        value={officialPhone}
                        onChange={(e) => setOfficialPhone(e.target.value)}
                        placeholder="9876543210"
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>GSTIN (Optional)</Label>
                      <Input value={gstin} onChange={(e) => setGstin(e.target.value)} className="mt-1" />
                    </div>
                  </div>

                  <div className="border-t pt-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-semibold text-sm">
                        Colleges / Constituent Institutes ({institutes.length})
                      </h3>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setInstitutes((prev) => [
                            ...prev,
                            { name: "", shortName: "", city: "", state: "", affiliationNumber: "", aisheCode: "" },
                          ])
                        }
                      >
                        <Plus className="h-4 w-4" /> Add Institute
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {institutes.map((inst, idx) => (
                        <div key={idx} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 grid sm:grid-cols-3 gap-2 relative">
                          <Input
                            placeholder="Institute Name"
                            value={inst.name}
                            onChange={(e) => {
                              const copy = [...institutes];
                              copy[idx].name = e.target.value;
                              setInstitutes(copy);
                            }}
                            required
                          />
                          <Input
                            placeholder="Short Name (e.g. SVCE)"
                            value={inst.shortName}
                            onChange={(e) => {
                              const copy = [...institutes];
                              copy[idx].shortName = e.target.value;
                              setInstitutes(copy);
                            }}
                            required
                          />
                          <div className="flex gap-2">
                            <Input
                              placeholder="City"
                              value={inst.city}
                              onChange={(e) => {
                                const copy = [...institutes];
                                copy[idx].city = e.target.value;
                                setInstitutes(copy);
                              }}
                              required
                            />
                            <Input
                              placeholder="State"
                              value={inst.state}
                              onChange={(e) => {
                                const copy = [...institutes];
                                copy[idx].state = e.target.value;
                                setInstitutes(copy);
                              }}
                              required
                            />
                            {institutes.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setInstitutes((p) => p.filter((_, i) => i !== idx))}
                              >
                                <Trash2 className="h-4 w-4 text-red-500" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border-t pt-4 grid sm:grid-cols-2 gap-4">
                    <div>
                      <Label>Super Admin Full Name</Label>
                      <Input
                        value={adminFullName}
                        onChange={(e) => setAdminFullName(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Designation</Label>
                      <Input
                        value={adminDesignation}
                        onChange={(e) => setAdminDesignation(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Admin Mobile (10-digit)</Label>
                      <Input
                        value={adminMobile}
                        onChange={(e) => setAdminMobile(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Admin Email (Optional)</Label>
                      <Input
                        type="email"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  </div>

                  {error && <p className="text-xs text-red-600">{error}</p>}

                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? "Saving Draft..." : "Continue to Step 2"}
                  </Button>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleStep2Submit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <Label>Login User ID Type</Label>
                      <Select
                        value={userIdType}
                        onChange={(e) => setUserIdType(e.target.value as "EMAIL" | "MOBILE")}
                        className="mt-1"
                      >
                        <option value="EMAIL">Email Address</option>
                        <option value="MOBILE">Mobile Number</option>
                      </Select>
                    </div>
                    <div>
                      <Label>{userIdType === "EMAIL" ? "Email Address" : "10-digit Mobile"}</Label>
                      <Input
                        value={userIdValue}
                        onChange={(e) => setUserIdValue(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Password (min 8 chars)</Label>
                      <Input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        minLength={8}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Confirm Password</Label>
                      <Input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        minLength={8}
                        required
                        className="mt-1"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={dpdpAccepted}
                      onChange={(e) => setDpdpAccepted(e.target.checked)}
                      required
                      className="mt-0.5"
                    />
                    <span>
                      I accept the Terms of Service &amp; Privacy Policy (DPDP Act 2023 consent) on
                      behalf of the institution.
                    </span>
                  </label>

                  {error && <p className="text-xs text-red-600">{error}</p>}

                  <div className="flex gap-3">
                    <Button type="button" variant="outline" onClick={() => setStep(1)}>
                      Back
                    </Button>
                    <Button type="submit" className="flex-1" disabled={loading}>
                      {loading ? "Creating College..." : "Complete Registration"}
                    </Button>
                  </div>
                </form>
              )}

              {step === 3 && createdCollege && (
                <div className="space-y-4">
                  <div className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <CheckCircle2 className="h-5 w-5" />
                      <span>{createdCollege.organisationName} is live!</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Share this unique College ID with your Staff, Students, and Consultants to sign up:
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="px-3 py-2 rounded bg-white dark:bg-slate-900 border font-mono text-lg font-bold">
                        {createdCollege.collegeId}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigator.clipboard.writeText(createdCollege.collegeId)}
                      >
                        <Copy className="h-4 w-4" /> Copy
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="font-semibold">Institute Codes:</div>
                    {createdCollege.institutes.map((inst) => (
                      <div key={inst.id} className="flex justify-between py-1 border-b">
                        <span>{inst.name}</span>
                        <code className="font-mono">{inst.code}</code>
                      </div>
                    ))}
                  </div>

                  <Link href={`/login?c=${createdCollege.collegeId}`} className="block">
                    <Button className="w-full">Proceed to Sign In</Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>
                {role === "STAFF" && "Staff Sign Up"}
                {role === "STUDENT" && "Student / Parent Sign Up"}
                {role === "CONSULTANT" && "Consultant Partner Sign Up"}
              </CardTitle>
              <CardDescription>
                A valid College ID from your institution is mandatory to register.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {memberDoneMsg ? (
                <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 space-y-3">
                  <p className="text-sm font-medium text-emerald-800 dark:text-emerald-200">
                    {memberDoneMsg}
                  </p>
                  <Link href={`/login?c=${memberCollegeId}`}>
                    <Button>Go to Login</Button>
                  </Link>
                </div>
              ) : !lookupResult ? (
                <form onSubmit={handleCollegeLookup} className="space-y-4">
                  <div>
                    <Label>College ID</Label>
                    <Input
                      value={memberCollegeId}
                      onChange={(e) => setMemberCollegeId(e.target.value.toUpperCase())}
                      placeholder="CLG-7K4M9Q2X"
                      required
                      className="mt-1 font-mono"
                    />
                  </div>
                  {error && <p className="text-xs text-red-600">{error}</p>}
                  <Button type="submit" disabled={loading}>
                    {loading ? "Verifying..." : "Verify College ID"}
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleMemberSubmit} className="space-y-4">
                  <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-sm">
                    Registering for: <strong>{lookupResult.collegeName}</strong>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <Label>Select Institute / College</Label>
                      <Select
                        value={selectedInstId}
                        onChange={(e) => setSelectedInstId(e.target.value)}
                        className="mt-1"
                      >
                        {lookupResult.institutes.map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.name} ({inst.instituteCode})
                          </option>
                        ))}
                      </Select>
                    </div>
                    {role === "STUDENT" && (
                      <div>
                        <Label>Account Type</Label>
                        <Select
                          value={memberPortal}
                          onChange={(e) => setMemberPortal(e.target.value as "STUDENT" | "GUARDIAN")}
                          className="mt-1"
                        >
                          <option value="STUDENT">Student</option>
                          <option value="GUARDIAN">Parent / Guardian</option>
                        </Select>
                      </div>
                    )}
                    <div>
                      <Label>Full Name</Label>
                      <Input
                        value={memberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>
                        {role === "STAFF"
                          ? "Department & Designation"
                          : role === "STUDENT"
                          ? "Program / Course"
                          : "Firm / Agency Name"}
                      </Label>
                      <Input
                        value={memberDeptOrProgram}
                        onChange={(e) => setMemberDeptOrProgram(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>
                        {role === "STAFF"
                          ? "Employee ID (Optional)"
                          : role === "STUDENT"
                          ? "Enrollment / Application No."
                          : "PAN / Territory"}
                      </Label>
                      <Input
                        value={memberExtraId}
                        onChange={(e) => setMemberExtraId(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Login User ID Type</Label>
                      <Select
                        value={memberUserIdType}
                        onChange={(e) => setMemberUserIdType(e.target.value as "EMAIL" | "MOBILE")}
                        className="mt-1"
                      >
                        <option value="MOBILE">Mobile Number</option>
                        <option value="EMAIL">Email Address</option>
                      </Select>
                    </div>
                    <div>
                      <Label>{memberUserIdType === "EMAIL" ? "Email" : "10-digit Mobile"}</Label>
                      <Input
                        value={memberUserIdValue}
                        onChange={(e) => setMemberUserIdValue(e.target.value)}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Password (min 8 chars)</Label>
                      <Input
                        type="password"
                        value={memberPassword}
                        onChange={(e) => setMemberPassword(e.target.value)}
                        minLength={8}
                        required
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label>Confirm Password</Label>
                      <Input
                        type="password"
                        value={memberConfirmPassword}
                        onChange={(e) => setMemberConfirmPassword(e.target.value)}
                        minLength={8}
                        required
                        className="mt-1"
                      />
                    </div>
                  </div>

                  {error && <p className="text-xs text-red-600">{error}</p>}

                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setLookupResult(null)}>
                      Change College ID
                    </Button>
                    <Button type="submit" className="flex-1" disabled={loading}>
                      {loading ? "Submitting..." : "Submit Registration"}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        )}

        <p className="text-center text-sm text-slate-500 mt-6">
          Already have an account?{" "}
          <Link href="/login" className="text-blue-600 hover:underline font-medium">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <SignupContent />
    </Suspense>
  );
}
