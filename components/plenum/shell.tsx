"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { setAiEnabled, setLocale, signOut } from "@/app/(painel)/actions";
import { acknowledgeAllAlerts } from "@/app/(painel)/_actions/alerts";
import { useI18n } from "@/components/panel/i18n-provider";
import type { Role } from "@/lib/leads/stages";
import { BrandMark, Icon, type IconName } from "./icon";
import { Av, initials } from "./ui";

export type ShellAlert = {
  id: string;
  kind: string;
  title: string;
  leadId: string | null;
  ago: string;
};

type Props = {
  tenantName: string;
  displayName: string;
  email: string;
  userId: string;
  role: Role;
  aiEnabled: boolean;
  counts: { newLeads: number; waiting: number };
  alerts: ShellAlert[];
  children: ReactNode;
};

type NavItem = { href: string; label: string; icon: IconName; count?: number; roles?: Role[] };

const FIELD: Role[] = ["owner", "manager", "sales", "office"];
/** Plenum: the dashboard is for owners, managers and sales. */
const SELLERS: Role[] = ["owner", "manager", "sales"];
const MANAGERS: Role[] = ["owner", "manager"];

/** Plenum app frame: dark sidebar, top bar with language, notifications and user menu. */
export function Shell(props: Props) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const [navOpen, setNavOpen] = useState(false);
  const [menu, setMenu] = useState<"bell" | "user" | null>(null);
  const [pending, startTransition] = useTransition();
  const top = useRef<HTMLElement>(null);
  const manager = props.role === "owner" || props.role === "manager";

  // Close the open menu on any click outside the top bar.
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!top.current?.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menu]);

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: t.pl.nav.overview,
      items: [
        { href: "/", label: t.pl.nav.myday, icon: "sun" },
        { href: "/dashboard", label: t.pl.nav.dashboard, icon: "dash", roles: SELLERS },
      ],
    },
    {
      title: t.pl.nav.sales,
      items: [
        {
          href: "/leads",
          label: t.pl.nav.leads,
          icon: "users",
          count: props.counts.newLeads,
          roles: FIELD,
        },
        {
          href: "/messages",
          label: t.pl.nav.messages,
          icon: "chat",
          count: props.counts.waiting,
          roles: FIELD,
        },
        { href: "/schedule", label: t.pl.nav.agenda, icon: "cal" },
        { href: "/reports", label: t.pl3.nav.reports, icon: "clip" },
        { href: "/recovery", label: t.pl3.nav.recovery, icon: "refresh", roles: FIELD },
        {
          href: "/campaigns",
          label: t.pl.nav.campaigns,
          icon: "chart",
          roles: MANAGERS,
        },
      ],
    },
    {
      title: t.pl.nav.team,
      items: [
        { href: "/team", label: t.pl.nav.teamPage, icon: "team", roles: FIELD },
        { href: "/automations", label: t.pl.nav.automations, icon: "bolt", roles: MANAGERS },
      ],
    },
    {
      title: t.pl.nav.enable,
      items: [{ href: "/playbook", label: t.pl.nav.playbook, icon: "book" }],
    },
    {
      title: t.pl.nav.system,
      items: [{ href: "/settings", label: t.pl.nav.settings, icon: "gear", roles: MANAGERS }],
    },
  ];

  const active = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="app">
      <aside className={navOpen ? "side open" : "side"} id="side">
        <div className="brand">
          <div className="logo">
            <BrandMark />
          </div>
          <div>
            <b>Plenum</b>
            <small>{t.pl.tagline}</small>
          </div>
        </div>
        <div className="ws">
          <div className="ws-btn">
            <span className="av">{initials(props.tenantName)}</span>
            <span className="nm">
              <b>{props.tenantName}</b>
              <span>{t.pl.company}</span>
            </span>
          </div>
        </div>
        <nav className="nav" aria-label="Main">
          {groups.map((g) => {
            const items = g.items.filter((i) => !i.roles || i.roles.includes(props.role));
            if (items.length === 0) return null;
            return (
              <div key={g.title} style={{ display: "contents" }}>
                <div className="nav-h">{g.title}</div>
                {items.map((i) => (
                  <Link
                    key={i.href}
                    href={i.href}
                    aria-current={active(i.href) ? "page" : undefined}
                    onClick={() => setNavOpen(false)}
                  >
                    <Icon name={i.icon} />
                    {i.label}
                    {i.count ? <span className="cnt">{i.count}</span> : null}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="side-foot">
          <i style={{ background: props.aiEnabled ? "var(--good)" : "var(--bad)" }} />
          {props.aiEnabled ? t.pl.foot.aiOn : t.pl.foot.aiOff}
        </div>
      </aside>
      <div
        className={navOpen ? "scrim on" : "scrim"}
        id="scrim"
        onClick={() => setNavOpen(false)}
      />

      <div className="main">
        <header className="top" id="top" ref={top}>
          <button
            type="button"
            className="ib burger"
            aria-label={t.pl.nav.menu}
            onClick={() => setNavOpen((v) => !v)}
          >
            <Icon name="menu" />
          </button>
          <div className="co">{props.tenantName}</div>
          <div className="sp" />
          <div className="seg" role="group" aria-label={t.pl.nav.language}>
            {(["en", "pt"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={locale === l}
                disabled={pending}
                onClick={() => startTransition(() => setLocale(l))}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="pop">
            <button
              type="button"
              className="ib"
              aria-label={t.pl.top.notifications}
              aria-expanded={menu === "bell"}
              onClick={() => setMenu((m) => (m === "bell" ? null : "bell"))}
            >
              <Icon name="bell" />
              {props.alerts.length > 0 && <span className="dot">{props.alerts.length}</span>}
            </button>
            {menu === "bell" && (
              <div className="menu notifs">
                <h4>
                  {t.pl.top.notifications}
                  {props.alerts.length > 0 && (
                    <button
                      type="button"
                      className="btn sm g"
                      disabled={pending}
                      onClick={() => startTransition(async () => void (await acknowledgeAllAlerts()))}
                    >
                      {t.pl.top.markRead}
                    </button>
                  )}
                </h4>
                <div className="nlist">
                  {props.alerts.length === 0 && (
                    <div className="nitem">
                      <div className="sm">{t.pl.top.noNotifications}</div>
                    </div>
                  )}
                  {props.alerts.map((a) => (
                    <NotifItem key={a.id} alert={a} onOpen={() => setMenu(null)} />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="pop">
            <button
              type="button"
              className="btn hide-m"
              style={{ padding: "4px 10px 4px 5px" }}
              aria-expanded={menu === "user"}
              onClick={() => setMenu((m) => (m === "user" ? null : "user"))}
            >
              <Av name={props.displayName} id={props.userId} />
              {props.displayName.split(" ")[0]}{" "}
              <span className="pill">{t.team.roles[props.role]}</span>
            </button>
            <button
              type="button"
              className="ib mob-only"
              aria-label={t.pl.top.user}
              onClick={() => setMenu((m) => (m === "user" ? null : "user"))}
            >
              <Av name={props.displayName} id={props.userId} />
            </button>
            {menu === "user" && (
              <div className="menu">
                <div className="sm" style={{ padding: "6px 10px" }}>
                  {props.email}
                </div>
                <hr />
                {manager && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => void (await setAiEnabled(!props.aiEnabled)))
                    }
                  >
                    <Icon name="bolt" size={16} />
                    {props.aiEnabled ? t.pl.top.aiOn : t.pl.top.aiOff}
                  </button>
                )}
                <Link
                  href="/account/password"
                  onClick={() => setMenu(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    padding: "9px 10px",
                    borderRadius: 8,
                    fontWeight: 500,
                    color: "inherit",
                    textDecoration: "none",
                  }}
                >
                  <Icon name="edit" size={16} />
                  {t.pl.top.password}
                </Link>
                <hr />
                <button type="button" onClick={() => startTransition(() => signOut())}>
                  <Icon name="out" size={16} />
                  {t.pl.top.signOut}
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="view" id="view">
          {props.children}
        </main>
      </div>
    </div>
  );
}

function NotifItem({ alert, onOpen }: { alert: ShellAlert; onOpen: () => void }) {
  const router = useRouter();
  const kind = alert.kind === "emergency" ? "alert" : alert.kind.includes("visit") ? "visit" : "lead";
  const icon: IconName = kind === "alert" ? "alert" : kind === "visit" ? "cal" : "users";
  return (
    <div
      className="nitem un"
      role={alert.leadId ? "link" : undefined}
      onClick={() => {
        if (!alert.leadId) return;
        onOpen();
        router.push(`/leads?lead=${alert.leadId}`);
      }}
    >
      <div className={`ni ${kind}`}>
        <Icon name={icon} size={16} />
      </div>
      <div>
        {alert.title}
        <small>{alert.ago}</small>
      </div>
    </div>
  );
}
