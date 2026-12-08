"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  addReportPhoto,
  createVisitReport,
  draftReportFromNotes,
} from "@/app/(painel)/_actions/reports";
import { useI18n } from "@/components/panel/i18n-provider";
import { Icon } from "@/components/plenum/icon";
import { Modal } from "@/components/plenum/modal";
import {
  LOSS_REASONS,
  type LossReason,
  MAX_PHOTO_BYTES,
  NEXT_STEPS,
  type NextStep,
  OBJECTIONS,
  type Objection,
  OUTCOMES,
  type Outcome,
  PHOTO_CATEGORIES,
  type PhotoCategory,
  PHOTO_TYPES,
} from "@/lib/recovery/rules";

export type ReportTarget = {
  leadId: string;
  appointmentId: string;
  /** "Name · date" shown under the title. */
  label: string;
  recommended: string;
  quoteDollars: number | null;
};

/* ---------- photos: downscale in the browser, then upload one by one ---------- */

const MAX_SIDE = 1600;

async function preparePhoto(file: File): Promise<File | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    if (!blob) return null;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    // The browser cannot decode it (e.g. HEIC outside Safari): send as is when allowed.
    return file.type in PHOTO_TYPES && file.size <= MAX_PHOTO_BYTES ? file : null;
  }
}

export type PendingPhoto = { file: File; category: PhotoCategory; preview: string };

/** Uploads photos to a report. Returns how many failed. */
export async function uploadPhotos(reportId: string, photos: PendingPhoto[]): Promise<number> {
  let failed = 0;
  for (const p of photos) {
    const ready = await preparePhoto(p.file);
    if (!ready || ready.size > MAX_PHOTO_BYTES) {
      failed++;
      continue;
    }
    const form = new FormData();
    form.set("reportId", reportId);
    form.set("category", p.category);
    form.set("file", ready);
    const r = await addReportPhoto(form).catch(() => ({ ok: false as const }));
    if (!r.ok) failed++;
  }
  return failed;
}

export function PhotoPicker({
  photos,
  onChange,
  heading = true,
}: {
  photos: PendingPhoto[];
  onChange: (next: PendingPhoto[]) => void;
  heading?: boolean;
}) {
  const { t } = useI18n();
  const rp = t.pl3.rp;
  const [category, setCategory] = useState<PhotoCategory>("before");
  return (
    <div style={{ marginBottom: 14 }}>
      {heading && (
        <>
          <span
            style={{
              display: "flex",
              gap: 6,
              alignItems: "center",
              fontWeight: 500,
              marginBottom: 4,
            }}
          >
            <Icon name="cam" size={14} />
            {rp.photos}
          </span>
          <div className="sm" style={{ marginBottom: 8 }}>
            {rp.photosSub}
          </div>
        </>
      )}
      <div className="acts" style={{ gap: 8, marginBottom: 8 }}>
        <select
          className="in"
          style={{ width: "auto" }}
          value={category}
          onChange={(e) => setCategory(e.target.value as PhotoCategory)}
          aria-label={rp.photos}
        >
          {PHOTO_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {rp.ph[c]}
            </option>
          ))}
        </select>
        <label className="btn">
          <Icon name="upload" size={15} />
          {rp.addPhotos}
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              onChange([
                ...photos,
                ...files.map((file) => ({ file, category, preview: URL.createObjectURL(file) })),
              ]);
            }}
          />
        </label>
      </div>
      {photos.length > 0 && (
        <div className="att">
          {photos.map((p, i) => (
            <div className="a ph" key={p.preview}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
              <img alt="" src={p.preview} />
              <span>
                <b>{rp.ph[p.category]}</b>
                <br />
                {p.file.name.slice(0, 22)}
              </span>
              <button
                type="button"
                className="btn sm g"
                aria-label="remove"
                onClick={() => onChange(photos.filter((_, j) => j !== i))}
              >
                <Icon name="x" size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- dictation ---------- */

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function speechRecognition(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/* ---------- the report modal ---------- */

type Fields = {
  diagnosis: string;
  work: string;
  recommended: string;
  quote: string;
  customerNotes: string;
  objections: Objection[];
  outcome: Outcome;
  lostReason: LossReason | "";
  nextStep: NextStep | "";
  nextDate: string;
};

function inTwoDays(): string {
  return new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
}

export function ReportModal({
  target,
  canQuote,
  onClose,
}: {
  target: ReportTarget;
  canQuote: boolean;
  onClose: () => void;
}) {
  const { locale, t } = useI18n();
  const rp = t.pl3.rp;
  const router = useRouter();
  const [f, setF] = useState<Fields>(() => ({
    diagnosis: "",
    work: "",
    recommended: target.recommended,
    quote: target.quoteDollars ? String(target.quoteDollars) : "",
    customerNotes: "",
    objections: [],
    outcome: "estimate",
    lostReason: "",
    nextStep: "call",
    nextDate: inTwoDays(),
  }));
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [aiMsg, setAiMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const [pending, start] = useTransition();
  const [filling, startFill] = useTransition();
  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => setF((x) => ({ ...x, [k]: v }));

  const toggleMic = () => {
    if (rec.current) {
      rec.current.stop();
      return;
    }
    const SR = speechRecognition();
    if (!SR) {
      setAiMsg({ ok: false, text: rp.noMic });
      return;
    }
    const r = new SR();
    r.lang = locale === "pt" ? "pt-BR" : "en-US";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res?.isFinal) text += `${res[0]?.transcript ?? ""} `;
      }
      if (text) setNotes((n) => `${n} ${text}`.trim());
    };
    r.onend = () => {
      rec.current = null;
      setRecording(false);
    };
    rec.current = r;
    setRecording(true);
    r.start();
  };

  const fill = () =>
    startFill(async () => {
      setAiMsg(null);
      const r = await draftReportFromNotes(target.leadId, notes, locale).catch(() => null);
      if (!r || !r.ok) {
        setAiMsg({ ok: false, text: r?.error === "not_configured" ? rp.aiOff : rp.aiError });
        return;
      }
      const d = r.draft;
      setF((x) => ({
        ...x,
        diagnosis: d.diagnosis || x.diagnosis,
        work: d.work || x.work,
        recommended: d.recommended || x.recommended,
        quote: canQuote && d.quote_dollars ? String(d.quote_dollars) : x.quote,
        customerNotes: d.customer_notes || x.customerNotes,
        objections: d.objections.length ? d.objections : x.objections,
        outcome: d.outcome ?? x.outcome,
        lostReason: d.lost_reason ?? x.lostReason,
        nextStep: d.next_step ?? x.nextStep,
      }));
      setAiMsg({ ok: true, text: rp.filled });
    });

  const save = () =>
    start(async () => {
      setMsg(null);
      if (["followup", "lost"].includes(f.outcome) && !f.lostReason) {
        setMsg({ ok: false, text: rp.needReason });
        return;
      }
      const r = await createVisitReport({
        leadId: target.leadId,
        appointmentId: target.appointmentId,
        diagnosis: f.diagnosis,
        work: f.work,
        recommended: f.recommended,
        quote: canQuote ? f.quote : "",
        customerNotes: f.customerNotes,
        objections: f.objections,
        outcome: f.outcome,
        lostReason: f.lostReason,
        nextStep: f.nextStep,
        nextDate: f.nextDate,
      }).catch(() => ({ ok: false as const, error: "error" as const }));
      if (!r.ok) {
        const text =
          r.error === "reason_required"
            ? rp.needReason
            : r.error === "value_required"
              ? rp.needValue
              : r.error === "duplicate"
                ? rp.duplicate
                : t.common.error;
        setMsg({ ok: false, text });
        return;
      }
      const failed = photos.length ? await uploadPhotos(r.reportId, photos) : 0;
      if (failed) {
        setMsg({ ok: false, text: rp.photoError });
        router.push(`/reports?report=${r.reportId}`, { scroll: false });
        onClose();
        return;
      }
      onClose();
      router.push(`/reports?report=${r.reportId}`, { scroll: false });
    });

  return (
    <Modal
      title={rp.report}
      wide
      onClose={onClose}
      footer={
        <>
          {msg && (
            <span
              className="sm"
              role="status"
              style={{ color: msg.ok ? "var(--good)" : "var(--bad)" }}
            >
              {msg.text}
            </span>
          )}
          <button type="button" className="btn" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="button" className="btn p" disabled={pending} onClick={save}>
            {pending ? rp.saving : rp.save}
          </button>
        </>
      }
    >
      <div className="sm" style={{ marginTop: -6, marginBottom: 12 }}>
        {target.label}
      </div>

      <div className="callout" style={{ display: "block", marginBottom: 16 }}>
        <b>
          <Icon name="mic" size={14} /> {rp.dictate}
        </b>
        <div className="sm" style={{ margin: "2px 0 8px" }}>
          {rp.dictateSub}
        </div>
        <textarea
          className="in"
          rows={3}
          value={notes}
          placeholder={rp.dictatePh}
          onChange={(e) => setNotes(e.target.value)}
          aria-label={rp.dictate}
        />
        <div className="acts" style={{ marginTop: 8, alignItems: "center" }}>
          <button type="button" className={recording ? "btn d" : "btn"} onClick={toggleMic}>
            <Icon name="mic" size={14} />
            {recording ? rp.stop : rp.record}
          </button>
          <button
            type="button"
            className="btn p"
            disabled={filling || notes.trim().length < 10}
            onClick={fill}
          >
            <Icon name="bolt" size={14} />
            {filling ? rp.filling : rp.fill}
          </button>
          {aiMsg && (
            <span
              className="sm"
              role="status"
              style={{ color: aiMsg.ok ? "var(--good)" : "var(--bad)" }}
            >
              {aiMsg.text}
            </span>
          )}
        </div>
      </div>

      <div className="fg">
        <label className="f full">
          <span>{rp.diagnosis}</span>
          <textarea
            className="in"
            value={f.diagnosis}
            placeholder={rp.diagnosisPh}
            onChange={(e) => set("diagnosis", e.target.value)}
            maxLength={4000}
          />
        </label>
        <label className="f full">
          <span>{rp.work}</span>
          <textarea
            className="in"
            value={f.work}
            placeholder={rp.workPh}
            onChange={(e) => set("work", e.target.value)}
            maxLength={4000}
          />
        </label>
        <label className="f">
          <span>{rp.recommended}</span>
          <input
            className="in"
            value={f.recommended}
            onChange={(e) => set("recommended", e.target.value)}
            maxLength={500}
          />
        </label>
        <label className="f">
          <span>{rp.quote} (USD)</span>
          <input
            className="in"
            type="number"
            min={0}
            step={50}
            value={f.quote}
            readOnly={!canQuote}
            title={canQuote ? undefined : rp.quoteOwner}
            placeholder={canQuote ? "" : rp.quoteOwner}
            onChange={(e) => set("quote", e.target.value)}
          />
        </label>
        <label className="f full">
          <span>{rp.custNotes}</span>
          <textarea
            className="in"
            value={f.customerNotes}
            onChange={(e) => set("customerNotes", e.target.value)}
            maxLength={4000}
          />
        </label>
      </div>

      <div className="f" style={{ marginBottom: 14 }}>
        <span style={{ display: "block", fontWeight: 500, marginBottom: 6 }}>{rp.objections}</span>
        <div className="tgl">
          {OBJECTIONS.map((o) => (
            <label key={o}>
              <input
                type="checkbox"
                checked={f.objections.includes(o)}
                onChange={(e) =>
                  set(
                    "objections",
                    e.target.checked ? [...f.objections, o] : f.objections.filter((x) => x !== o),
                  )
                }
              />
              <span>{rp.obj[o]}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="f" style={{ marginBottom: 14 }}>
        <span style={{ display: "block", fontWeight: 500, marginBottom: 6 }}>{rp.outcome}</span>
        <div className="tgl">
          {OUTCOMES.map((o) => (
            <label key={o}>
              <input
                type="radio"
                name="outcome"
                checked={f.outcome === o}
                onChange={() => set("outcome", o)}
              />
              <span>{rp.outcomes[o]}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="fg">
        <label className="f">
          <span>{rp.notClosed}</span>
          <select
            className="in"
            value={f.lostReason}
            onChange={(e) => set("lostReason", e.target.value as LossReason | "")}
          >
            <option value="">{rp.none}</option>
            {LOSS_REASONS.map((x) => (
              <option key={x} value={x}>
                {rp.loss[x]}
              </option>
            ))}
          </select>
        </label>
        <label className="f">
          <span>{rp.nextStep}</span>
          <select
            className="in"
            value={f.nextStep}
            onChange={(e) => set("nextStep", e.target.value as NextStep | "")}
          >
            {NEXT_STEPS.map((x) => (
              <option key={x} value={x}>
                {rp.ns[x]}
              </option>
            ))}
            <option value="">{rp.none}</option>
          </select>
        </label>
        <label className="f">
          <span>{rp.nextDate}</span>
          <input
            className="in"
            type="date"
            value={f.nextDate}
            onChange={(e) => set("nextDate", e.target.value)}
          />
        </label>
      </div>

      <PhotoPicker photos={photos} onChange={setPhotos} />
    </Modal>
  );
}

/** "New report": pick one of the visits without a report, then fill it. */
export function NewReportButton({
  targets,
  canQuote,
}: {
  targets: ReportTarget[];
  canQuote: boolean;
}) {
  const { t } = useI18n();
  const rp = t.pl3.rp;
  const [step, setStep] = useState<"closed" | "pick" | "form">("closed");
  const [choice, setChoice] = useState(targets[0]?.appointmentId ?? "");
  const target = targets.find((x) => x.appointmentId === choice);
  return (
    <>
      <button type="button" className="btn p" onClick={() => setStep("pick")}>
        <Icon name="plus" size={16} />
        {rp.new}
      </button>
      {step === "pick" && (
        <Modal
          title={rp.new}
          onClose={() => setStep("closed")}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setStep("closed")}>
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="btn p"
                disabled={!target}
                onClick={() => setStep("form")}
              >
                {rp.report}
              </button>
            </>
          }
        >
          {targets.length ? (
            <label className="f">
              <span>{rp.pickVisit}</span>
              <select className="in" value={choice} onChange={(e) => setChoice(e.target.value)}>
                {targets.map((x) => (
                  <option key={x.appointmentId} value={x.appointmentId}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="sm">{rp.noVisits}</div>
          )}
        </Modal>
      )}
      {step === "form" && target && (
        <ReportModal target={target} canQuote={canQuote} onClose={() => setStep("closed")} />
      )}
    </>
  );
}

export function CompleteVisitButton({
  target,
  canQuote,
}: {
  target: ReportTarget;
  canQuote: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn sm p" onClick={() => setOpen(true)}>
        {t.pl3.rp.complete}
      </button>
      {open && <ReportModal target={target} canQuote={canQuote} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Adds photos to an existing report (report drawer). */
export function AddPhotosBox({ reportId }: { reportId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <div>
      <PhotoPicker photos={photos} onChange={setPhotos} heading={false} />
      {photos.length > 0 && (
        <div className="acts" style={{ alignItems: "center" }}>
          <button
            type="button"
            className="btn p sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const failed = await uploadPhotos(reportId, photos);
                setError(failed > 0);
                setPhotos([]);
                router.refresh();
              })
            }
          >
            <Icon name="upload" size={14} />
            {pending ? t.pl3.rp.saving : t.pl3.rp.addPhotos}
          </button>
        </div>
      )}
      {error && (
        <div className="sm" style={{ color: "var(--bad)" }}>
          {t.pl3.rp.photoError}
        </div>
      )}
    </div>
  );
}
