"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { PageHead } from "@/components/plenum/ui";
import {
  PLAYBOOK,
  PLAYBOOK_TABS,
  PLAYBOOK_VERSION,
  type PlaybookCard,
  type PlaybookTab,
} from "@/lib/playbook/content";

type Progress = Record<string, boolean>;

// Checklist and training progress per device (localStorage), like the Plenum reference.
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // Blocked storage: start empty.
  }
}

function parse(raw: string | null): Progress {
  try {
    return raw ? (JSON.parse(raw) as Progress) : {};
  } catch {
    return {}; // Corrupt value: start empty.
  }
}

/** Progress for one list, plus toggle and reset that always start from the stored value. */
function useProgress(key: string): [Progress, (id: string) => void, () => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => readStorage(key),
    () => null,
  );
  const value = useMemo(() => parse(raw), [raw]);
  const write = (next: Progress) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage full or blocked: progress is not kept.
    }
    for (const notify of listeners) notify();
  };
  const toggle = (id: string) => {
    const current = parse(readStorage(key));
    write({ ...current, [id]: !current[id] });
  };
  return [value, toggle, () => write({})];
}

export function PlaybookView({ company }: { company: string }) {
  const { locale, t } = useI18n();
  const pb = t.pl2.pb;
  const L = locale === "pt" ? 1 : 0;
  const [tab, setTab] = useState<PlaybookTab>("company");
  const [check, toggleCheck, resetCheck] = useProgress("plenum.pb.check");
  const [train, toggleTrain] = useProgress("plenum.pb.train");

  const cards = (list: readonly PlaybookCard[]) => (
    <div className="grid g2">
      {list.map((s) => (
        <ScriptCard key={s.id} title={s.t[L]} body={s.b[L]} />
      ))}
    </div>
  );

  let body;
  if (tab === "scripts") body = cards(PLAYBOOK.scripts);
  else if (tab === "close") body = cards(PLAYBOOK.close);
  else if (tab === "obj") body = cards(PLAYBOOK.obj);
  else if (tab === "follow")
    body = (
      <>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="sm">{pb.followHint}</div>
        </div>
        {cards(PLAYBOOK.follow)}
      </>
    );
  else if (tab === "check") {
    const all = PLAYBOOK.check.reduce((a, g) => a + g.i.length, 0);
    const done = PLAYBOOK.check.reduce((a, g) => a + g.i.filter((i) => check[i[0]]).length, 0);
    body = (
      <>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>
              {pb.progress}: {done}/{all}
            </h3>
            <button type="button" className="btn sm" onClick={resetCheck}>
              {pb.reset}
            </button>
          </div>
          <div className="hb-k">
            <i style={{ width: `${(done / all) * 100}%` }} />
          </div>
          <div className="sm" style={{ marginTop: 8 }}>
            {pb.savedHere}
          </div>
        </div>
        <div className="grid g3">
          {PLAYBOOK.check.map((g) => (
            <div className="card" key={g.g[0]}>
              <div className="card-h">
                <h3>{g.g[L]}</h3>
              </div>
              {g.i.map((i) => {
                const on = Boolean(check[i[0]]);
                return (
                  <div className={on ? "li done" : "li"} key={i[0]}>
                    <button
                      type="button"
                      className={on ? "chk on" : "chk"}
                      aria-pressed={on}
                      aria-label={i[L + 1]}
                      onClick={() => toggleCheck(i[0])}
                    >
                      {on && <Icon name="check" />}
                    </button>
                    <div className="grow tt">{i[L + 1]}</div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </>
    );
  } else if (tab === "train") {
    const done = PLAYBOOK.train.filter((x) => train[x.id]).length;
    body = (
      <>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>
              {pb.trainProgress}: {done}/{PLAYBOOK.train.length}
            </h3>
          </div>
          <div className="hb-k">
            <i style={{ width: `${(done / PLAYBOOK.train.length) * 100}%` }} />
          </div>
        </div>
        <div className="grid g2">
          {PLAYBOOK.train.map((x, n) => {
            const on = Boolean(train[x.id]);
            return (
              <div className="card" key={x.id}>
                <div className="who" style={{ gap: 12, alignItems: "flex-start" }}>
                  <span className="av" style={{ width: 34, height: 34 }}>
                    {n + 1}
                  </span>
                  <div className="grow">
                    <b style={{ font: "600 15px var(--fd)" }}>{x.t[L]}</b>
                    <div className="sm" style={{ margin: "3px 0 10px" }}>
                      {x.d[L]}
                    </div>
                    <span className="pill">
                      <Icon name="note" size={11} />
                      {pb.pages} {x.p}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={on ? "btn sm" : "btn sm p"}
                    onClick={() => toggleTrain(x.id)}
                  >
                    {on ? (
                      <>
                        <Icon name="check" size={14} />
                        {pb.completed}
                      </>
                    ) : (
                      pb.markDone
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  } else {
    body = (
      <>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="sm">
            {pb.source} {PLAYBOOK_VERSION}
          </div>
        </div>
        {cards(PLAYBOOK.company)}
      </>
    );
  }

  return (
    <>
      <PageHead eyebrow={`${t.pl.nav.enable} · ${company}`} title={pb.title} sub={pb.sub} />
      <div className="tabs" role="tablist">
        {PLAYBOOK_TABS.map((x) => (
          <button
            key={x}
            type="button"
            role="tab"
            aria-selected={tab === x}
            onClick={() => setTab(x)}
          >
            {pb.tabs[x]}
          </button>
        ))}
      </div>
      {body}
    </>
  );
}

function ScriptCard({ title, body }: { title: string; body: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: nothing to do.
    }
  };
  return (
    <div className="scr">
      <h4>
        <span>{title}</span>
        <span style={{ display: "flex", gap: 6 }}>
          <button type="button" className="btn sm" onClick={copy}>
            <Icon name={copied ? "check" : "copy"} size={13} />
            {copied ? t.pl2.pb.copied : t.pl2.pb.copy}
          </button>
        </span>
      </h4>
      <p>{body}</p>
    </div>
  );
}
