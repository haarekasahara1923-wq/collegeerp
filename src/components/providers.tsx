"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { SessionProvider } from "next-auth/react";

type Lang = "en" | "hi";

interface UiPrefsContextValue {
  lang: Lang;
  toggleLang: () => void;
  dark: boolean;
  toggleDark: () => void;
  selectedCollegeId: string;
  setSelectedCollegeId: (id: string) => void;
}

const UiPrefsContext = createContext<UiPrefsContextValue>({
  lang: "en",
  toggleLang: () => {},
  dark: false,
  toggleDark: () => {},
  selectedCollegeId: "",
  setSelectedCollegeId: () => {},
});

export function useUiPrefs() {
  return useContext(UiPrefsContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>("en");
  const [dark, setDark] = useState(false);
  const [selectedCollegeId, setSelectedCollegeIdState] = useState("");

  useEffect(() => {
    const savedCollege = localStorage.getItem("collegeos_selected_college");
    if (savedCollege) {
      setSelectedCollegeIdState(savedCollege);
    }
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

  const setSelectedCollegeId = (id: string) => {
    setSelectedCollegeIdState(id);
    if (id) {
      localStorage.setItem("collegeos_selected_college", id);
    } else {
      localStorage.removeItem("collegeos_selected_college");
    }
  };

  return (
    <SessionProvider>
      <UiPrefsContext.Provider
        value={{ lang, toggleLang, dark, toggleDark, selectedCollegeId, setSelectedCollegeId }}
      >
        {children}
      </UiPrefsContext.Provider>
    </SessionProvider>
  );
}
