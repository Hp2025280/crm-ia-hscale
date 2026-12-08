"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type NumberRow = { tenant_id: string; e164: string };
type MessageRow = {
  id: string;
  direction: "inbound" | "outbound";
  sender_type: string;
  body: string;
  status: string;
  blocked_reason: string | null;
  template_key: string | null;
  created_at: string;
};

// DEV ONLY seed values (supabase/seed.sql).
const DEV_FORM_KEY = "dev-only-high-flow-web-form";
const DEV_CONSENT_VERSION = "draft-2026-12-04";

export function SmsSimulator() {
  const [numbers, setNumbers] = useState<NumberRow[]>([]);
  const [business, setBusiness] = useState("");
  const [lead, setLead] = useState("+16175550123");
  const [firstName, setFirstName] = useState("Alex");
  const [body, setBody] = useState("");
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const params = new URLSearchParams({ business, lead });
    const res = await fetch(`/api/dev/sms?${params}`);
    if (!res.ok) return;
    const data = (await res.json()) as { numbers: NumberRow[]; messages: MessageRow[] };
    setNumbers(data.numbers);
    setMessages(data.messages);
    if (!business && data.numbers[0]) setBusiness(data.numbers[0].e164);
  }, [business, lead]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), 2000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh]);

  async function sendInbound() {
    if (!body.trim()) return;
    const res = await fetch("/api/dev/sms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ business, lead, body }),
    });
    const result = (await res.json()) as { outcome?: string; keyword?: string | null };
    setNotice(
      result.keyword === "stop" || result.keyword === "help" || result.keyword === "start"
        ? `Keyword ${result.keyword.toUpperCase()} recorded. In production Twilio sends the reply.`
        : `Inbound: ${result.outcome ?? "error"}`,
    );
    setBody("");
    void refresh();
  }

  async function submitForm() {
    const res = await fetch(`/api/leads/${DEV_FORM_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: firstName,
        phone: lead,
        service_type: "repair",
        consent: true,
        consent_version: DEV_CONSENT_VERSION,
        page_url: "http://localhost:3000/dev/sms",
      }),
    });
    setNotice(
      `Form: HTTP ${res.status} ${res.status === 201 ? "(new lead)" : res.status === 200 ? "(existing lead)" : ""}`,
    );
    void refresh();
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6 font-sans">
      <h1 className="text-xl font-semibold">SMS simulator (local only)</h1>
      <p className="text-sm text-neutral-500">
        You play the lead. Nothing is sent to Twilio. Needs <code>npm run dev:all</code> (Inngest)
        for the welcome SMS and alerts.
      </p>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Business number
          <select
            className="rounded border px-2 py-1"
            value={business}
            onChange={(e) => setBusiness(e.target.value)}
          >
            {numbers.map((n) => (
              <option key={n.e164} value={n.e164}>
                {n.e164}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Lead phone
          <input
            className="rounded border px-2 py-1"
            value={lead}
            onChange={(e) => setLead(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          Lead first name (form)
          <input
            className="rounded border px-2 py-1"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
        </label>
        <div className="flex items-end">
          <Button variant="outline" onClick={() => void submitForm()}>
            Submit landing-page form
          </Button>
        </div>
      </div>

      <div className="flex min-h-64 flex-col gap-2 rounded border p-3">
        {messages.length === 0 && <p className="text-sm text-neutral-500">No messages yet.</p>}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
              m.direction === "inbound"
                ? "self-end bg-blue-600 text-white"
                : "self-start bg-neutral-100 text-neutral-900"
            }`}
          >
            <div>{m.body}</div>
            <div className="mt-1 text-[11px] opacity-70">
              {m.direction === "inbound" ? "lead" : m.sender_type} · {m.status}
              {m.blocked_reason ? ` (${m.blocked_reason})` : ""}
              {m.template_key ? ` · ${m.template_key}` : ""}
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          className="flex-1 rounded border px-2 py-1 text-sm"
          placeholder="Type as the lead (try STOP, HELP, “stop texting me”)"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void sendInbound()}
        />
        <Button onClick={() => void sendInbound()}>Send</Button>
      </div>
      {notice && <p className="text-sm text-neutral-600">{notice}</p>}
    </main>
  );
}
