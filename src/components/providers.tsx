"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { SessionProvider } from "next-auth/react";

type Lang = "en" | "hi";

interface UiPrefsContextValue {
  lang: Lang;
  toggleLang: () => void;
  dark: boolean;
  toggleDark: () => void;
}

const UiPrefsContext = createContext<UiPrefsContextValue>({
  lang: "en",
  toggleLang: () => {},
  dark: false,
  toggleDark: () => {},
});

export function useUiPrefs() {
  return useContext(UiPrefsContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>("en");
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const savedLang = localStorage.getItem("collegeos_lang");
    if (savedLang === "hi" || savedLang === "en") {
      setLang(savedLang);
      document.documentElement.lang = savedLang;
    }
    const savedTheme = localStorage.getItem("collegeos_theme");
    if (savedTheme === "dark") {
      setDark(true);
      document.documentElement.classList.add("dark");
    } else if (savedTheme === "light") {
      setDark(false);
      document.documentElement.classList.remove("dark");
    }
  }, []);

  const toggleLang = () => {
    setLang((prev) => {
      const next: Lang = prev === "en" ? "hi" : "en";
      localStorage.setItem("collegeos_lang", next);
      document.documentElement.lang = next;
      return next;
    });
  };

  const toggleDark = () => {
    setDark((prev) => {
      const next = !prev;
      localStorage.setItem("collegeos_theme", next ? "dark" : "light");
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  };

  return (
    <SessionProvider>
      <UiPrefsContext.Provider value={{ lang, toggleLang, dark, toggleDark }}>
        {children}
      </UiPrefsContext.Provider>
    </SessionProvider>
  );
}
