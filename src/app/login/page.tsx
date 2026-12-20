"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { GraduationCap, Lock, Building2, UserCheck, Briefcase, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PublicPortal = "SUPER_ADMIN" | "STAFF" | "STUDENT" | "CONSULTANT";

const PORTAL_OPTIONS: Array<{
  id: PublicPortal;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { id: "SUPER_ADMIN", label: "Super Admin", desc: "University / Group Owner", icon: <Building2 className="h-4 w-4" /> },
  { id: "STAFF", label: "Staff", desc: "Principal, HOD, Faculty, Accounts", icon: <UserCheck className="h-4 w-4" /> },
  { id: "STUDENT", label: "Student / Parent", desc: "Student & Guardian Portal", icon: <Users className="h-4 w-4" /> },
  { id: "CONSULTANT", label: "Consultant", desc: "Admission Partner", icon: <Briefcase className="h-4 w-4" /> },
];

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledCollege = searchParams.get("c") ?? "";

  const [portal, setPortal] = useState<PublicPortal>("SUPER_ADMIN");
  const [collegeId, setCollegeId] = useState(prefilledCollege);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotCollegeId, setForgotCollegeId] = useState(prefilledCollege);
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotMessage, setForgotMessage] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await signIn("credentials", {
        identifier: identifier.trim(),
        password,
        collegeId: collegeId.trim(),
        portal,
        redirect: false,
      });

      if (!res || res.error) {
        setError("Invalid credentials or College ID. Please check and try again.");
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setForgotMessage("");
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        collegeId: forgotCollegeId,
        identifier: forgotIdentifier,
      }),
    });
    const data = await res.json();
    setForgotMessage(data.message ?? "Request submitted to your College Super Admin.");
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <Link href="/" className="inline-flex items-center gap-2 font-bold text-xl">
          <div className="h-9 w-9 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span>CollegeOS</span>
        </Link>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Sign in to your institution portal
        </p>
      </div>

      <Card className="sm:mx-auto sm:w-full sm:max-w-md">
        <CardHeader>
          <CardTitle>Portal Sign In</CardTitle>
          <CardDescription>Select your portal and enter your User ID &amp; password</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 mb-5">
            {PORTAL_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPortal(opt.id)}
                className={`p-2.5 rounded-lg border text-left transition-colors ${
                  portal === opt.id
                    ? "border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                    : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {opt.icon}
                  <span>{opt.label}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">{opt.desc}</div>
              </button>
            ))}
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="collegeId">
                College ID {portal === "SUPER_ADMIN" ? "(Optional)" : "(Required)"}
              </Label>
              <Input
                id="collegeId"
                placeholder="e.g. CLG-7K4M9Q2X"
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value.toUpperCase())}
                required={portal !== "SUPER_ADMIN"}
                className="mt-1 font-mono"
              />
            </div>

            <div>
              <Label htmlFor="identifier">User ID (Email or 10-digit Mobile)</Label>
              <Input
                id="identifier"
                placeholder="email@college.edu.in or 9876543210"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                className="mt-1"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-xs text-blue-600 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="mt-1"
              />
            </div>

            {error && (
              <div className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              <Lock className="h-4 w-4" />
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            New here?{" "}
            <Link href="/signup" className="text-blue-600 font-medium hover:underline">
              Register College or Sign Up
            </Link>
          </div>
        </CardContent>
      </Card>

      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setForgotOpen(false)}
        >
          <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <CardHeader>
              <CardTitle>Request Password Reset</CardTitle>
              <CardDescription>
                No OTP required. Your College Super Admin will set a temporary password for you.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <Label>College ID</Label>
                  <Input
                    value={forgotCollegeId}
                    onChange={(e) => setForgotCollegeId(e.target.value.toUpperCase())}
                    placeholder="CLG-7K4M9Q2X"
                    required
                    className="mt-1 font-mono"
                  />
                </div>
                <div>
                  <Label>Your Email or Mobile</Label>
                  <Input
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                {forgotMessage && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded">
                    {forgotMessage}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                    Close
                  </Button>
                  <Button type="submit">Submit Request</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
