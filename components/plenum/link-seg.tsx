"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/**
 * Plenum switch that changes a query parameter. Plenum styles target buttons (.seg button,
 * .chip, .tabs button), so these are buttons that navigate, not links.
 */
export function LinkSeg({
  value,
  options,
  hrefs,
  chips,
  tabs,
}: {
  value: string;
  options: { value: string; label: string }[];
  /** URL for each option value. */
  hrefs: Record<string, string>;
  /** Plenum filter chips (.chips > .chip). */
  chips?: boolean;
  /** Plenum tabs (.tabs > button[role=tab]). */
  tabs?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (v: string) => start(() => router.push(hrefs[v] ?? "?", { scroll: false }));
  if (tabs) {
    return (
      <div className="tabs" role="tablist" aria-busy={pending}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={value === o.value}
            onClick={() => go(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className={chips ? "chips" : "seg"} role="group" aria-busy={pending}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={chips ? "chip" : undefined}
          aria-pressed={value === o.value}
          onClick={() => go(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
