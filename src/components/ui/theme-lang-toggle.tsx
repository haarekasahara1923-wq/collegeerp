"use client";

import React from "react";
import { Languages, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUiPrefs } from "@/components/providers";

export function ThemeLangToggle() {
  const { lang, toggleLang, dark, toggleDark } = useUiPrefs();

  return (
    <div className="flex items-center gap-2 shrink-0">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={toggleLang}
        title="Switch English / Hindi"
        className="gap-1.5"
      >
        <Languages className="h-4 w-4 shrink-0" />
        <span>{lang === "en" ? "EN / हिं" : "हिं / EN"}</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={toggleDark}
        title={dark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        className="gap-1.5"
      >
        {dark ? (
          <>
            <Sun className="h-4 w-4 text-amber-400 shrink-0" />
            <span className="hidden sm:inline">Light</span>
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Dark</span>
          </>
        )}
      </Button>
    </div>
  );
}
