"use client";

import React, { useEffect, useState } from "react";
import { Cake, Download, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface BirthdayWishCardProps {
  userId: string;
  todayStr: string;
  recipientName: string;
  roleLabel: string;
  subDetail?: string;
  branding: {
    name: string;
    logoUrl: string | null;
    addressLine: string;
    regNo: string;
    email: string;
    phone: string;
  };
  downloadUrl?: string;
}

export function BirthdayWishCard({
  userId,
  todayStr,
  recipientName,
  roleLabel,
  subDetail,
  branding,
  downloadUrl = "/api/birthday-card",
}: BirthdayWishCardProps) {
  const storageKey = `bday_dismissed_${userId}_${todayStr}`;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const dismissed = window.localStorage.getItem(storageKey);
      if (!dismissed) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, [storageKey]);

  function handleDismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // ignore storage errors
    }
  }

  if (!visible) return null;

  return (
    <div className="relative rounded-2xl overflow-hidden border-2 border-amber-400/80 shadow-lg bg-gradient-to-br from-blue-950 via-indigo-950 to-slate-900 text-white p-5 sm:p-6">
      {/* Top-right Close (×) Button */}
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Close birthday wish card"
        title="Close"
        className="absolute top-3 right-3 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition"
      >
        <X className="h-4 w-4" />
      </button>

      {/* College Branding Header */}
      <div className="flex items-center gap-3 pb-4 border-b border-white/15 pr-10">
        {branding.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.logoUrl}
            alt="College Logo"
            className="h-12 w-12 rounded-lg bg-white object-contain p-1 shrink-0"
          />
        )}
        <div className="min-w-0">
          <div className="text-sm sm:text-base font-bold text-amber-300 truncate">
            {branding.name}
          </div>
          {branding.addressLine && (
            <div className="text-[11px] text-blue-100/80 truncate">{branding.addressLine}</div>
          )}
          {(branding.regNo || branding.phone || branding.email) && (
            <div className="text-[10px] text-blue-200/70 truncate">
              {[
                branding.regNo ? `Reg: ${branding.regNo}` : "",
                branding.phone ? `Ph: ${branding.phone}` : "",
                branding.email,
              ]
                .filter(Boolean)
                .join(" • ")}
            </div>
          )}
        </div>
      </div>

      {/* Birthday Wish Body */}
      <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" /> Warm Birthday Wishes from College Management
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <Cake className="h-6 w-6 text-amber-400 shrink-0" />
            Happy Birthday, {recipientName}!
          </h2>
          <p className="text-xs text-blue-200">
            {roleLabel}
            {subDetail ? ` • ${subDetail}` : ""}
          </p>
          <p className="text-xs sm:text-sm text-slate-200 max-w-2xl pt-1 leading-relaxed">
            Wishing you a wonderful birthday filled with good health, happiness, and continued success.
            May this year bring you remarkable achievements!
          </p>
        </div>

        <div className="shrink-0">
          <a href={downloadUrl}>
            <Button className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold">
              <Download className="h-4 w-4" /> Download Birthday Card (PDF)
            </Button>
          </a>
        </div>
      </div>
    </div>
  );
}
