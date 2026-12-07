"use client";

import { createContext, useContext, useMemo } from "react";
import { en } from "@/i18n/en";
import { ur } from "@/i18n/ur";
import { useUiStore } from "@/store/ui.store";

const dictionaries = { en, ur };

const I18nContext = createContext({
  locale: "en",
  dir: "ltr",
  t: (key) => key,
});

function lookup(dict, key) {
  return key.split(".").reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : null), dict);
}

export function I18nProvider({ children }) {
  const locale = useUiStore((s) => s.locale);
  const value = useMemo(() => {
    const dict = dictionaries[locale] ?? en;
    const t = (key) => lookup(dict, key) ?? lookup(en, key) ?? key;
    return {
      locale,
      dir: locale === "ur" ? "rtl" : "ltr",
      t,
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
