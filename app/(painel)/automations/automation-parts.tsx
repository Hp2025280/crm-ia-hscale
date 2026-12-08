"use client";

import { useState, useTransition } from "react";
import {
  type SettingsResult,
  updateAutomation,
  updateCadenceStep,
} from "@/app/(painel)/_actions/settings";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import type { AutomationKey } from "@/lib/tenant/editable";

/** Saves on every change and shows a short status next to the control. */
function useAutoSave() {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = (action: () => Promise<SettingsResult>) =>
    start(async () => {
      setMsg(null);
      const r = await action().catch((): SettingsResult => ({ ok: false, error: "failed" }));
      setMsg(r.ok ? { ok: true, text: t.pl2.auto.saved } : { ok: false, text: t.pl2.auto.error });
    });
  const line = msg && (
    <span className="sm" role="status" style={{ color: msg.ok ? "var(--good)" : "var(--bad)" }}>
      {msg.text}
    </span>
  );
  return { pending, save, line };
}

function LivePill({ live }: { live: boolean }) {
  const { t } = useI18n();
  return (
    <span
      className={live ? "pill good" : "pill"}
      title={live ? undefined : t.pl2.auto.soonHint}
      style={{ marginLeft: 6 }}
    >
      {live ? t.pl2.auto.live : t.pl2.auto.soon}
    </span>
  );
}

export function AutomationCard(props: {
  automationKey: AutomationKey;
  title: string;
  description: string;
  on: boolean;
  live: boolean;
  canEdit: boolean;
  timing?: { value: number; unit: string; min: number; max: number };
}) {
  const { t } = useI18n();
  const [on, setOn] = useState(props.on);
  const [value, setValue] = useState(props.timing?.value ?? 0);
  const { pending, save, line } = useAutoSave();
  const persist = (nextOn: boolean, nextValue: number) =>
    save(() =>
      updateAutomation({
        key: props.automationKey,
        on: nextOn,
        value: props.timing ? nextValue : undefined,
      }),
    );
  return (
    <div className="card">
      <div className="who" style={{ gap: 12, alignItems: "flex-start" }}>
        <div className="av" style={{ width: 36, height: 36 }}>
          <Icon name="bolt" size={16} />
        </div>
        <div className="grow">
          <b style={{ font: "600 15px var(--fd)" }}>{props.title}</b>
          <LivePill live={props.live} />
          <div className="sm" style={{ marginTop: 3 }}>
            {props.description}
          </div>
          {props.timing && (
            <div style={{ marginTop: 10 }} className="who">
              <span className="sm">{t.pl2.auto.after}</span>
              <input
                className="in"
                type="number"
                min={props.timing.min}
                max={props.timing.max}
                style={{ width: 84 }}
                value={value}
                disabled={!props.canEdit || pending}
                onChange={(e) => setValue(Number(e.target.value))}
                onBlur={() => {
                  const v = Math.min(
                    props.timing!.max,
                    Math.max(props.timing!.min, Math.round(value) || props.timing!.min),
                  );
                  setValue(v);
                  if (v !== props.timing!.value) persist(on, v);
                }}
              />
              <span className="sm">{props.timing.unit}</span>
            </div>
          )}
          <div style={{ minHeight: 18, marginTop: 4 }}>{line}</div>
        </div>
        <label className="sw2">
          <input
            type="checkbox"
            checked={on}
            disabled={!props.canEdit || pending}
            aria-label={props.title}
            onChange={(e) => {
              setOn(e.target.checked);
              persist(e.target.checked, value);
            }}
          />
          <span />
        </label>
      </div>
    </div>
  );
}

export function CadenceStepRow(props: {
  stepKey: string;
  label: string;
  channel: "sms" | "call";
  enabled: boolean;
  live: boolean;
  canEdit: boolean;
  offset?: { value: number; unit: string; max: number };
}) {
  const { t } = useI18n();
  const a = t.pl2.auto;
  const [on, setOn] = useState(props.enabled);
  const [value, setValue] = useState(props.offset?.value ?? 0);
  const { pending, save, line } = useAutoSave();
  const persist = (nextOn: boolean, nextValue: number) =>
    save(() =>
      updateCadenceStep({
        key: props.stepKey,
        enabled: nextOn,
        offset: props.offset ? nextValue : undefined,
      }),
    );
  return (
    <div className="li">
      <span className="av" style={{ width: 30, height: 30 }}>
        <Icon name={props.channel === "sms" ? "sms" : "phone"} size={14} />
      </span>
      <div className="grow">
        <b>{props.label}</b>
        <LivePill live={props.live} />
        <div className="sm">
          {props.channel === "sms" ? a.sms : a.call}
          {props.offset ? (
            <>
              {" · "}
              <input
                className="in"
                type="number"
                min={1}
                max={props.offset.max}
                style={{ width: 70, display: "inline-block", padding: "2px 6px" }}
                value={value}
                disabled={!props.canEdit || pending}
                aria-label={props.label}
                onChange={(e) => setValue(Number(e.target.value))}
                onBlur={() => {
                  const v = Math.min(props.offset!.max, Math.max(1, Math.round(value) || 1));
                  setValue(v);
                  if (v !== props.offset!.value) persist(on, v);
                }}
              />{" "}
              {props.offset.unit}
            </>
          ) : null}
        </div>
      </div>
      {line}
      <label className="sw2">
        <input
          type="checkbox"
          checked={on}
          disabled={!props.canEdit || pending}
          aria-label={props.label}
          onChange={(e) => {
            setOn(e.target.checked);
            persist(e.target.checked, value);
          }}
        />
        <span />
      </label>
    </div>
  );
}
