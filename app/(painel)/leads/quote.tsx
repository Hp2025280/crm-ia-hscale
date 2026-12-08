"use client";

import { useState, useTransition } from "react";
import { saveQuote } from "@/app/(painel)/_actions/recovery";
import { useI18n } from "@/components/panel/i18n-provider";
import { money } from "@/components/plenum/ui";
import { type FinancingPlan, monthlyPayment, type QuoteOption } from "@/lib/recovery/rules";
import { FinancingButton } from "./financing";

/**
 * Plenum's 4-option quote (Essential, two intermediates, Premium). Only the owner edits it;
 * the server action re-checks the role. "Customer chose" sets the deal value on save.
 */
export function QuoteEditor({
  leadId,
  initial,
  plans,
}: {
  leadId: string;
  initial: QuoteOption[];
  plans: FinancingPlan[];
}) {
  const { t } = useI18n();
  const q = t.pl3.quote;
  const [opts, setOpts] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [pending, start] = useTransition();
  const ref = plans[1] ?? plans[0];

  const set = (i: number, patch: Partial<QuoteOption>) => {
    setStatus("idle");
    setOpts((prev) => prev.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  };
  const choose = (i: number) => {
    setStatus("idle");
    setOpts((prev) => prev.map((o, j) => ({ ...o, chosen: j === i && !o.chosen })));
  };

  return (
    <div>
      <h4>{q.title}</h4>
      <div className="sm" style={{ marginBottom: 8 }}>
        {q.hint}
      </div>
      <div className="qgrid">
        {opts.map((o, i) => (
          <div className={o.chosen ? "qopt on" : "qopt"} key={i}>
            <input
              className="in"
              value={o.name}
              maxLength={60}
              aria-label={`${q.title} ${i + 1}`}
              onChange={(e) => set(i, { name: e.target.value })}
            />
            <input
              className="in"
              value={o.desc}
              maxLength={500}
              placeholder={q.desc}
              onChange={(e) => set(i, { desc: e.target.value })}
            />
            <div className="two">
              <input
                className="in"
                type="number"
                min={0}
                step={50}
                placeholder="$"
                value={o.price_cents ? String(o.price_cents / 100) : ""}
                onChange={(e) =>
                  set(i, {
                    price_cents: Math.max(0, Math.round(Number(e.target.value) * 100) || 0),
                  })
                }
              />
              <input
                className="in"
                value={o.warranty}
                maxLength={120}
                placeholder={q.warranty}
                onChange={(e) => set(i, { warranty: e.target.value })}
              />
            </div>
            {o.price_cents > 0 && ref && (
              <div className="sm">
                {q.from} {money(monthlyPayment(o.price_cents, ref.apr, ref.months))}/{q.mo}
              </div>
            )}
            <div className="acts">
              <FinancingButton plans={plans} amountCents={o.price_cents || null} iconOnly />
              <button
                type="button"
                className={o.chosen ? "btn sm p" : "btn sm"}
                onClick={() => choose(i)}
              >
                {o.chosen ? q.chosen : q.choose}
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="acts" style={{ marginTop: 10, alignItems: "center" }}>
        <button
          type="button"
          className="btn sm p"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await saveQuote(leadId, opts);
              setStatus(r.ok ? "saved" : "error");
            })
          }
        >
          {q.save}
        </button>
        {status === "saved" && (
          <span className="sm" style={{ color: "var(--good)" }}>
            {q.saved}
          </span>
        )}
        {status === "error" && (
          <span className="sm" style={{ color: "var(--bad)" }}>
            {t.pl3.rec.error}
          </span>
        )}
      </div>
    </div>
  );
}
