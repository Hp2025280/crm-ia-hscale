"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { moveLeadStage } from "@/app/(painel)/_actions/leads";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";
import { Av, money, moneyShort, URGENCY_PILL } from "@/components/plenum/ui";
import { LEAD_STAGES, STAGE_COLOR, type LeadStage } from "@/lib/leads/stages";

export type PipelineCard = {
  id: string;
  stage: string;
  name: string;
  service: string;
  urgency: string;
  urgencyLabel: string;
  valueCents: number | null;
  source: string;
  owner: { id: string; name: string } | null;
  ago: string;
  /** Minutes since the lead came in, for leads nobody has contacted yet. */
  waitingMin: number | null;
};

/** Stage the "next" arrow moves to (Plenum's main path; requested → confirmed is a human step). */
const NEXT: Partial<Record<LeadStage, LeadStage>> = {
  new: "contacting",
  contacting: "qualified",
  qualified: "appointment_requested",
  appointment_confirmed: "visited",
  visited: "estimate",
  estimate: "won",
  recovery: "won",
};

export function useOpenLead() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (id: string) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("lead", id);
    router.push(`${pathname}?${sp.toString()}`, { scroll: false });
  };
}

/**
 * Leads as Plenum's kanban. Drag a card to another column to change its stage; dropping on
 * "won" asks for the deal value first (required, it is sent to Google Ads).
 */
export function Pipeline({ cards }: { cards: PipelineCard[] }) {
  const { t } = useI18n();
  const openLead = useOpenLead();
  const [items, setItems] = useState(cards);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [wonLead, setWonLead] = useState<PipelineCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function move(card: PipelineCard, stage: string, dealValue = "") {
    const previous = items;
    setError(null);
    setItems((list) =>
      list.map((c) =>
        c.id === card.id
          ? {
              ...c,
              stage,
              waitingMin: stage === "new" ? c.waitingMin : null,
              valueCents:
                stage === "won" && dealValue
                  ? Math.round(Number(dealValue.replace(/[$,\s]/g, "")) * 100)
                  : c.valueCents,
            }
          : c,
      ),
    );
    startTransition(async () => {
      const result = await moveLeadStage(card.id, stage, dealValue).catch(() => null);
      if (!result?.ok) {
        setItems(previous);
        setError(
          result && !result.ok && result.error === "value_required"
            ? t.lead.dealValueRequired
            : t.common.error,
        );
      }
    });
  }

  function moveTo(card: PipelineCard, stage: string) {
    if (card.stage === stage) return;
    if (stage === "won") setWonLead(card);
    else move(card, stage);
  }

  return (
    <>
      {error && (
        <div className="callout" role="alert">
          <Icon name="alert" />
          {error}
        </div>
      )}
      <div className="kan">
        {LEAD_STAGES.map((stage) => {
          const list = items.filter((c) => c.stage === stage);
          const total = list.reduce((sum, c) => sum + (c.valueCents ?? 0), 0);
          return (
            <div
              key={stage}
              className="kcol"
              data-stage={stage}
              aria-label={t.stage[stage]}
              style={
                over === stage
                  ? { outline: "2px dashed var(--brand)", outlineOffset: -2 }
                  : undefined
              }
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                setOver(stage);
              }}
              onDragLeave={() => setOver((s) => (s === stage ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                const card = items.find((c) => c.id === dragging);
                setDragging(null);
                setOver(null);
                if (card) moveTo(card, stage);
              }}
            >
              <div className="kh">
                <b>
                  <span className="sw" style={{ background: STAGE_COLOR[stage] }} />
                  {t.stage[stage]}
                </b>
                <small>
                  {list.length}
                  {total > 0 && ` · ${moneyShort(total)}`}
                </small>
              </div>
              {list.length === 0 && (
                <div className="sm" style={{ padding: "10px 4px" }}>
                  {t.pl.leads.dropHere}
                </div>
              )}
              {list.map((card) => {
                const next = NEXT[card.stage as LeadStage];
                const temp = URGENCY_PILL[card.urgency];
                return (
                  <div
                    key={card.id}
                    className="kcard"
                    draggable={!pending}
                    role="button"
                    tabIndex={0}
                    style={dragging === card.id ? { opacity: 0.5 } : undefined}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", card.id);
                      setDragging(card.id);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
                    onClick={() => openLead(card.id)}
                    onKeyDown={(e) => e.key === "Enter" && openLead(card.id)}
                  >
                    <div className="t1">
                      <b>{card.name}</b>
                      {temp && (
                        <span className={`pill ${temp}`}>
                          {temp === "hot" && <Icon name="flame" size={12} />}
                          {card.urgencyLabel}
                        </span>
                      )}
                    </div>
                    <div className="svc">{card.service}</div>
                    <div className="meta">
                      <span className="val">
                        {card.valueCents !== null ? money(card.valueCents) : "—"}
                      </span>
                      <span>{card.source}</span>
                    </div>
                    <div className="meta" style={{ marginTop: 8 }}>
                      <span className="who">
                        {card.owner && <Av name={card.owner.name} id={card.owner.id} />}
                        <span>{card.ago}</span>
                      </span>
                      {next && (
                        <button
                          type="button"
                          className="nx"
                          title={t.pl.leads.next}
                          aria-label={t.pl.leads.next}
                          disabled={pending}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveTo(card, next);
                          }}
                        >
                          <Icon name="r" size={14} />
                        </button>
                      )}
                    </div>
                    {card.waitingMin !== null && (
                      <div className="sla">
                        <span className={card.waitingMin > 15 ? "pill bad" : "pill warn"}>
                          <Icon name="clock" size={11} />
                          {t.pl.myday.waiting.replace("{t}", formatWait(card.waitingMin))}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {wonLead && (
        <WonModal
          name={wonLead.name}
          initialCents={wonLead.valueCents}
          onCancel={() => setWonLead(null)}
          onConfirm={(value) => {
            move(wonLead, "won", value);
            setWonLead(null);
          }}
        />
      )}
    </>
  );
}

function formatWait(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} d`;
}

/** Deal value prompt shown before a lead becomes "won". */
export function WonModal({
  name,
  initialCents,
  onCancel,
  onConfirm,
}: {
  name: string;
  initialCents: number | null;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(initialCents === null ? "" : (initialCents / 100).toFixed(2));
  const [invalid, setInvalid] = useState(false);

  return (
    <Modal
      title={t.leads.wonTitle}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {t.leads.cancel}
          </button>
          <button type="submit" form="won-form" className="btn p">
            <Icon name="check" size={15} />
            {t.leads.markWon}
          </button>
        </>
      }
    >
      <form
        id="won-form"
        onSubmit={(e) => {
          e.preventDefault();
          const clean = value.replace(/[$,\s]/g, "");
          if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean) || Number(clean) <= 0) {
            setInvalid(true);
            return;
          }
          onConfirm(clean);
        }}
      >
        <p className="sm" style={{ marginBottom: 12 }}>
          {t.leads.wonPrompt.replace("{name}", name)}
        </p>
        <label className="f">
          <span>{t.lead.dealValue}</span>
          <input
            className="in"
            autoFocus
            inputMode="decimal"
            placeholder="0.00"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setInvalid(false);
            }}
            aria-invalid={invalid || undefined}
          />
        </label>
        {invalid && (
          <div className="sm" style={{ color: "var(--bad)" }}>
            {t.lead.dealValueRequired}
          </div>
        )}
      </form>
    </Modal>
  );
}
