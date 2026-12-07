import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import {
  DEFAULT_LOCALE,
  DICTIONARIES,
  type Dictionary,
  isLocale,
  LOCALE_COOKIE,
  type Locale,
} from "@/lib/i18n/dictionaries";

/** Panel language from the "lang" cookie. Reads the request: call inside a Suspense boundary. */
export const getLocale = cache(async (): Promise<Locale> => {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
});

export async function getDictionary(): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getLocale();
  return { locale, t: DICTIONARIES[locale] };
}
