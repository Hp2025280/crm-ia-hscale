"use client";

import { CalendarDays, ChartColumn, Inbox, LogOut, Sun, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { setAiEnabled, setLocale, signOut } from "@/app/(painel)/actions";
import { useI18n } from "@/components/panel/i18n-provider";
import { cn } from "@/lib/utils";

type Props = {
  tenantName: string;
  displayName: string;
  role: "owner" | "manager" | "agent";
  aiEnabled: boolean;
  counts: { today: number };
};

export function Sidebar({ tenantName, displayName, role, aiEnabled, counts }: Props) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const items = [
    { href: "/", label: t.nav.today, icon: Sun, badge: counts.today },
    { href: "/leads", label: t.nav.leads, icon: Inbox },
    { href: "/schedule", label: t.nav.schedule, icon: CalendarDays },
    { href: "/reports", label: t.nav.reports, icon: ChartColumn },
    { href: "/team", label: t.nav.team, icon: Users },
  ];
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-gradient-to-b from-side-1 to-side-2 text-side-ink">
      <div className="px-5 pt-6 pb-4">
        <p className="font-heading text-xl font-bold tracking-tight text-white">
          Plen<span className="text-mint">um</span>
        </p>
        <p className="mt-1 truncate text-xs text-side-dim">{tenantName}</p>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {items.map(({ href, label, icon: Icon, badge }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
              isActive(href)
                ? "bg-white/10 text-white shadow-[inset_3px_0_0_var(--mint)]"
                : "text-side-ink/80 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className="size-4" />
            <span className="flex-1">{label}</span>
            {badge ? (
              <span className="rounded-full bg-ember px-2 py-0.5 text-[11px] font-semibold text-white">
                {badge}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>

      <div className="space-y-3 border-t border-white/10 px-5 py-4 text-xs">
        <button
          type="button"
          disabled={role === "agent" || pending}
          onClick={() => startTransition(() => void setAiEnabled(!aiEnabled))}
          className="flex w-full items-center gap-2 rounded-md text-left disabled:cursor-default"
          title={role === "agent" ? t.common.notAllowed : undefined}
        >
          <span className={cn("size-2 rounded-full", aiEnabled ? "bg-good" : "bg-bad")} />
          <span>{aiEnabled ? t.nav.aiOn : t.nav.aiOff}</span>
        </button>

        <div className="flex gap-1">
          {(["en", "pt"] as const).map((l) => (
            <button
              key={l}
              type="button"
              disabled={pending}
              onClick={() => startTransition(() => setLocale(l))}
              className={cn(
                "rounded-md px-2 py-1 font-semibold uppercase",
                locale === l ? "bg-white/15 text-white" : "text-side-dim hover:text-white",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-side-dim">{displayName}</span>
          <button
            type="button"
            onClick={() => startTransition(() => signOut())}
            className="flex items-center gap-1 text-side-dim hover:text-white"
          >
            <LogOut className="size-3.5" />
            {t.nav.signOut}
          </button>
        </div>
      </div>
    </aside>
  );
}
