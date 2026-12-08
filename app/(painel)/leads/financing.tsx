"use client";

import { useState } from "react";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";
import { money } from "@/components/plenum/ui";
import { type FinancingPlan, monthlyPayment } from "@/lib/recovery/rules";

/**
 * Financing simulator (Plenum). Estimates only — not a credit offer. The text can be copied;
 * texts to the lead still go through the conversation (single send gate).
 */
export function FinancingButton({
  plans,
  amountCents,
  small = true,
  iconOnly,
}: {
  plans: FinancingPlan[];
  amountCents: number | null;
  small?: boolean;
  iconOnly?: boolean;
}) {
  const { t } = useI18n();
  const fin = t.pl3.fin;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(amountCents ? String(Math.round(amountCents / 100)) : "");
  const [down, setDown] = useState("0");
  const [copied, setCopied] = useState(false);

  const total = Math.max(0, Math.round(Number(amount) * 100) || 0);
  const downCents = Math.min(total, Math.max(0, Math.round(Number(down) * 100) || 0));
  const financed = total - downCents;
  const text = [
    fin.textHead
      .replace("{amount}", money(total))
      .replace("{down}", downCents ? fin.textDown.replace("{down}", money(downCents)) : ""),
    ...plans.map(
      (p) => `• ${p.name}: ${money(monthlyPayment(financed, p.apr, p.months))}${fin.perMonth}`,
    ),
    fin.textFoot,
  ].join("\n");

  // No approved plans → no simulator (playbook: confirm terms before simulating).
  if (!plans.length) return null;
  return (
    <>
      <button
        type="button"
        className={small ? "btn sm" : "btn"}
        onClick={() => setOpen(true)}
        title={fin.title}
        aria-label={fin.title}
      >
        <Icon name="dollar" size={14} />
        {!iconOnly && fin.button}
      </button>
      {open && (
        <Modal
          title={fin.title}
          wide
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {fin.close}
              </button>
              <button
                type="button"
                className="btn p"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                <Icon name={copied ? "check" : "copy"} size={15} />
                {copied ? fin.copied : fin.copy}
              </button>
            </>
          }
        >
          <div className="sm" style={{ marginTop: -6, marginBottom: 12 }}>
            {fin.sub}
          </div>
          <div className="fg">
            <label className="f">
              <span>{fin.amount}</span>
              <input
                className="in"
                type="number"
                min={0}
                step={100}
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setCopied(false);
                }}
              />
            </label>
            <label className="f">
              <span>{fin.down}</span>
              <input
                className="in"
                type="number"
                min={0}
                step={100}
                value={down}
                onChange={(e) => {
                  setDown(e.target.value);
                  setCopied(false);
                }}
              />
            </label>
          </div>
          <div className="finrow head">
            <span>{fin.plan}</span>
            <span>{fin.financed}</span>
            <span>{fin.monthly}</span>
          </div>
          {plans.map((p) => (
            <div className="finrow" key={p.id}>
              <span>{p.name}</span>
              <span>{money(financed)}</span>
              <b>{money(monthlyPayment(financed, p.apr, p.months))}</b>
            </div>
          ))}
          <div className="sm" style={{ marginTop: 8 }}>
            {fin.note}
          </div>
        </Modal>
      )}
    </>
  );
}
