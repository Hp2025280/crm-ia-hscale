import type { ReactNode } from "react";
import { STAGE_COLOR } from "@/lib/leads/stages";
import { Icon, type IconName } from "./icon";

/** Small building blocks with Plenum's markup (classes from app/plenum.css). */

export function PageHead({
  eyebrow,
  title,
  sub,
  children,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="ph">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {children && <div className="acts">{children}</div>}
    </div>
  );
}

export function Sect({
  title,
  count,
  action,
  children,
}: {
  title: string;
  count?: number;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card sect">
      <div className="card-h">
        <h3>
          {title}
          {count !== undefined && <span className="c">{count}</span>}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return <div className="sm">{children}</div>;
}

export function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Stable avatar color (c0–c5) for a person. */
export function avatarClass(key: string): string {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `c${h % 6}`;
}

export function Av({ name, id, size }: { name: string; id?: string; size?: number }) {
  return (
    <span
      className={`av ${avatarClass(id ?? name)}`}
      title={name}
      style={size ? { width: size, height: size, fontSize: Math.round(size / 3) } : undefined}
    >
      {initials(name)}
    </span>
  );
}

export function StagePill({ stage, label }: { stage: string; label: string }) {
  const color = STAGE_COLOR[stage as keyof typeof STAGE_COLOR] ?? "#7a8aa0";
  return (
    <span className="pill" style={{ borderColor: color, color }}>
      {label}
    </span>
  );
}

export function Pill({
  tone,
  icon,
  children,
  title,
}: {
  tone?: "good" | "bad" | "warn" | "info" | "hot" | "warm" | "cold";
  icon?: IconName;
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className={tone ? `pill ${tone}` : "pill"} title={title}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

export function Tel({ phone, label }: { phone: string; label: string }) {
  return (
    <a className="tel" href={`tel:${phone}`}>
      <Icon name="phone" size={13} />
      {label}
    </a>
  );
}

/** Urgency → Plenum temperature pill. */
export const URGENCY_PILL: Record<string, "hot" | "warm" | "cold" | undefined> = {
  emergency: "hot",
  urgent: "hot",
  normal: "warm",
  low: "cold",
};

/** US dollars, always "$12,500" (Plenum shows US formatting in both languages). */
export function money(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

/** "$152K" style totals for column headers. */
export function moneyShort(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`;
  if (dollars >= 1000) return `$${Math.round(dollars / 1000)}K`;
  return `$${Math.round(dollars)}`;
}
