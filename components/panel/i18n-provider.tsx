"use client";

import { createContext, type ReactNode, use } from "react";
import type { Dictionary, Locale } from "@/lib/i18n/dictionaries";

const I18nContext = createContext<{ locale: Locale; t: Dictionary } | null>(null);

export function I18nProvider({
  locale,
  t,
  children,
}: {
  locale: Locale;
  t: Dictionary;
  children: ReactNode;
}) {
  return <I18nContext value={{ locale, t }}>{children}</I18nContext>;
}

export function useI18n(): { locale: Locale; t: Dictionary } {
  const value = use(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
