"use client";

import { useActionState, useState } from "react";
import { PUBLIC_TEXT } from "@/lib/i18n/public";
import { type BookingPeriod, CALLBACK_TIMES } from "@/lib/landing/booking";
import type { PublicPageKind } from "@/lib/landing/public-pages";
import { type PublicFormState, submitPublicRequest } from "./public-actions";

type Day = { date: string; periods: BookingPeriod[] };

function dayLabel(date: string, lang: "en" | "pt"): string {
  // Dates are calendar days in the company's timezone: format them as plain dates (UTC noon).
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === "pt" ? "pt-BR" : "en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function PublicForm({
  kind,
  lang,
  days,
  services,
  consentText,
  phone,
}: {
  kind: PublicPageKind;
  lang: "en" | "pt";
  days: Day[];
  services: { key: string; name: string }[];
  consentText: string;
  phone: { e164: string; label: string } | null;
}) {
  const tx = PUBLIC_TEXT[lang];
  const book = kind === "book";
  const [day, setDay] = useState("");
  const [period, setPeriod] = useState<BookingPeriod | "">("");
  const [state, action, pending] = useActionState<PublicFormState, FormData>(
    submitPublicRequest.bind(null, kind),
    { status: "idle" },
  );

  const chosenDay = days.find((d) => d.date === day);
  const when = day && period ? `${dayLabel(day, lang)} · ${tx.period[period]}` : "";
  const bad = (f: string) => state.status === "error" && state.fields.includes(f);
  const sooner = phone && (
    <p className="sm">
      {tx.sooner} <a href={`tel:${phone.e164}`}>{phone.label}</a>
    </p>
  );

  if (state.status === "ok") {
    const [title, body] =
      state.outcome === "requested"
        ? [tx.doneBook, tx.doneBookText]
        : state.outcome === "updated"
          ? [tx.doneUpdated, tx.doneUpdatedText]
          : state.outcome === "outside_area"
            ? [tx.doneArea, tx.doneAreaText]
            : [tx.doneCallback, tx.doneCallbackText];
    return (
      <div className="pubok" role="status">
        <h2>{title}</h2>
        <p>{body.replace("{when}", when)}</p>
        {sooner}
      </div>
    );
  }

  return (
    <>
      {book && (
        <>
          <h4>1. {tx.pickDay}</h4>
          {days.length ? (
            <div className="chipsrow">
              {days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  className={day === d.date ? "chipb on" : "chipb"}
                  aria-pressed={day === d.date}
                  onClick={() => {
                    setDay(d.date);
                    if (period && !d.periods.includes(period)) setPeriod("");
                  }}
                >
                  {dayLabel(d.date, lang)}
                </button>
              ))}
            </div>
          ) : (
            <div className="sm">{tx.noDays}</div>
          )}
          {chosenDay && (
            <>
              <h4>2. {tx.pickPeriod}</h4>
              <div className="chipsrow">
                {chosenDay.periods.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={period === p ? "chipb on" : "chipb"}
                    aria-pressed={period === p}
                    onClick={() => setPeriod(p)}
                  >
                    {tx.period[p]}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {(!book || (day && period)) && (
        <form action={action} noValidate={false}>
          <h4>
            {book ? "3. " : ""}
            {tx.details}
          </h4>
          {book && (
            <>
              <input type="hidden" name="day" value={day} />
              <input type="hidden" name="period" value={period} />
            </>
          )}
          <div className="fg">
            <label className="f">
              <span>{tx.name} *</span>
              <input
                className="in"
                name="name"
                autoComplete="name"
                required
                maxLength={120}
                aria-invalid={bad("name") || bad("first_name")}
              />
            </label>
            <label className="f">
              <span>{tx.phone} *</span>
              <input
                className="in"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                maxLength={30}
                aria-invalid={bad("phone")}
              />
            </label>
          </div>
          {book && (
            <div className="fg">
              <label className="f">
                <span>{tx.address}</span>
                <input
                  className="in"
                  name="address"
                  autoComplete="street-address"
                  maxLength={200}
                />
              </label>
              <label className="f">
                <span>{tx.zip} *</span>
                <input
                  className="in"
                  name="zip"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  pattern="\d{5}"
                  maxLength={5}
                  required
                  aria-invalid={bad("zip")}
                />
              </label>
            </div>
          )}
          <label className="f">
            <span>{tx.service}</span>
            <select className="in" name="service" defaultValue="">
              <option value="">{tx.serviceAny}</option>
              {services.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {!book && (
            <label className="f">
              <span>{tx.when}</span>
              <select className="in" name="when" defaultValue="asap">
                {CALLBACK_TIMES.map((w) => (
                  <option key={w} value={w}>
                    {tx.whenOpt[w]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="f">
            <span>{tx.note}</span>
            <textarea className="in" name="note" rows={2} maxLength={1000} />
          </label>
          <label
            className="f"
            style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12 }}
          >
            <input
              type="checkbox"
              name="consent"
              required
              style={{ marginTop: 2 }}
              aria-invalid={bad("consent")}
            />
            <span style={{ margin: 0 }}>
              <b>{tx.consentLabel}.</b> {consentText}
            </span>
          </label>
          {/* Honeypot: hidden from people, bots fill it. */}
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            style={{ position: "absolute", left: -9999 }}
          />
          <button className="btn p block" type="submit" disabled={pending}>
            {pending ? tx.sending : book ? tx.submitBook : tx.submitCallback}
          </button>
          {state.status === "error" && (
            <div className="note bad" role="alert" style={{ marginTop: 10 }}>
              {state.fields.includes("day")
                ? tx.errDay
                : state.fields.includes("page")
                  ? tx.errGeneric
                  : tx.errFields}
            </div>
          )}
        </form>
      )}
      {sooner && <div style={{ marginTop: 14, textAlign: "center" }}>{sooner}</div>}
    </>
  );
}
