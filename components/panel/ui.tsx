import type { ReactNode } from "react";
import { cardClass, sectionTitleClass } from "@/components/panel/styles";
import { cn } from "@/lib/utils";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <h1 className="font-heading text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

export function Section({
  title,
  count,
  children,
  className,
  action,
}: {
  title: string;
  count?: number;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section className={cn(cardClass, "p-5", className)}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className={sectionTitleClass}>
          {title}
          {count ? (
            <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-dark">
              {count}
            </span>
          ) : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

const TONES = {
  neutral: "bg-surface-2 text-muted-foreground border-border",
  brand: "bg-brand-soft text-brand-dark border-transparent",
  good: "bg-good/10 text-good border-transparent",
  bad: "bg-bad/10 text-bad border-transparent",
  hot: "bg-hot/10 text-hot border-transparent",
  warm: "bg-warm/10 text-warm border-transparent",
  cold: "bg-cold/10 text-cold border-transparent",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export const STAGE_TONE: Record<string, Tone> = {
  new: "brand",
  contacting: "cold",
  qualified: "warm",
  appointment_requested: "hot",
  appointment_confirmed: "good",
  won: "good",
  lost: "bad",
  dormant: "neutral",
};

export const URGENCY_TONE: Record<string, Tone> = {
  emergency: "bad",
  urgent: "hot",
  normal: "neutral",
  low: "neutral",
  unknown: "neutral",
};

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-border/60", className)} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
