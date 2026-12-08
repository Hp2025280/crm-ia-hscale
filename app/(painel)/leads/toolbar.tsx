"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { LEAD_STAGES } from "@/lib/leads/stages";

type Option = { value: string; label: string };

/** Plenum's leads toolbar: search, owner, source, status and period filters, Kanban/List. */
export function LeadToolbar({
  owners,
  sources,
  view,
}: {
  owners: Option[];
  sources: Option[];
  view: "board" | "list";
}) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  const push = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("lead");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Debounced search.
  useEffect(() => {
    if (q.trim() === (params.get("q") ?? "")) return;
    const timer = setTimeout(() => push("q", q.trim()), 300);
    return () => clearTimeout(timer);
  });

  const viewHref = (v: "board" | "list") => {
    const next = new URLSearchParams(params.toString());
    next.delete("lead");
    if (v === "list") next.set("view", "list");
    else next.delete("view");
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  const select = (key: string, all: string, options: Option[], aria?: string) => (
    <select
      className="in"
      aria-label={aria ?? all}
      value={params.get(key) ?? ""}
      onChange={(e) => push(key, e.target.value)}
    >
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );

  return (
    <div className="tb">
      <div className="search">
        <Icon name="search" />
        <input
          className="in"
          type="search"
          value={q}
          placeholder={t.pl.leads.search}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {select("owner", t.pl.leads.allOwners, [
        { value: "none", label: t.pl.leads.noOwner },
        ...owners,
      ])}
      {select("source", t.pl.leads.allSources, sources)}
      {view === "list" &&
        select(
          "stage",
          t.pl.leads.allStages,
          LEAD_STAGES.map((s) => ({ value: s, label: t.stage[s] })),
        )}
      {select(
        "period",
        t.pl.leads.allTime,
        ["7", "30", "90"].map((n) => ({ value: n, label: t.pl.leads.days.replace("{n}", n) })),
      )}
      <div className="seg" style={{ marginLeft: "auto" }}>
        {(["board", "list"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => router.push(viewHref(v), { scroll: false })}
          >
            {v === "board" ? t.pl.leads.kanban : t.pl.leads.list}
          </button>
        ))}
      </div>
    </div>
  );
}
