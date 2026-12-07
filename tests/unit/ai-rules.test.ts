import { describe, expect, it } from "vitest";
import { toModelMessages } from "@/lib/ai/agent";
import { detectEmergency } from "@/lib/ai/emergency";
import { checkAiReply } from "@/lib/ai/guards";
import {
  buildContextBlock,
  buildSystemBlocks,
  buildTenantPrompt,
  type PromptTenant,
} from "@/lib/ai/prompt";

describe("emergency detection", () => {
  it.each([
    "I smell gas near the furnace",
    "there's a gas leak in the basement",
    "Our CO alarm keeps going off",
    "carbon monoxide detector beeping",
    "smoke coming out of the vents",
    "the unit is sparking",
    "the furnace caught fire",
    "burning smell from the heater",
    "Sinto cheiro de gás na cozinha",
    "está saindo fumaça do aparelho",
    "o ar condicionado está soltando faísca",
    "alarme de monóxido tocando",
  ])("flags %s", (text) => {
    expect(detectEmergency(text).length).toBeGreaterThan(0);
  });

  it.each([
    "My gas furnace is not heating",
    "The furnace won't fire up",
    "AC is broken and it's very hot",
    "No heat since yesterday",
    "Can I get a quote for a new system?",
    "meu ar condicionado não liga",
  ])("does not flag %s", (text) => {
    expect(detectEmergency(text)).toEqual([]);
  });
});

describe("AI reply guard", () => {
  it("passes a normal qualification reply", () => {
    expect(checkAiReply("Thanks! Is your system completely down, or is it still running?")).toEqual(
      [],
    );
    expect(checkAiReply("The team will go over pricing details when they call you.")).toEqual([]);
    expect(checkAiReply("I can't confirm appointments or discuss discounts.")).toEqual([]);
  });

  it.each([
    ["The diagnostic visit is $89.", "mentions_price"],
    ["It usually costs around 150 dollars", "mentions_price"],
    ["We can give you a 10% off discount", "mentions_price"],
    ["We offer a free estimate!", "mentions_price"],
    ["I can give you a small discount", "mentions_price"],
    ["We'll apply the senior discount", "mentions_price"],
    ["You're all set for Tuesday morning.", "confirms_appointment"],
    ["Your appointment is confirmed for 9am.", "confirms_appointment"],
    ["Great, we've booked you for tomorrow", "confirms_appointment"],
    ["See you on Monday!", "confirms_appointment"],
    ["Hi, I'm Julia from High Flow", "claims_to_be_a_person"],
    ["", "empty"],
    ["x".repeat(500), "too_long"],
  ])("blocks %s", (text, violation) => {
    expect(checkAiReply(text)).toContain(violation);
  });
});

describe("approved offer text", () => {
  const offer =
    "Yes, the estimate visit is free. Financing options are available, and the team will go over details.";

  it("lets the exact approved text through", () => {
    expect(checkAiReply(`Good question! ${offer} What is your ZIP code?`, offer)).toEqual([]);
  });

  it("still blocks offers outside the approved text", () => {
    expect(checkAiReply("We offer a free estimate!", offer)).toContain("mentions_price");
    expect(checkAiReply(`${offer} It's only $89 otherwise.`, offer)).toContain("mentions_price");
    expect(checkAiReply("We have 0% financing for 12 months.", offer)).toContain("mentions_price");
  });

  it("blocks the offer when the tenant has no approved text", () => {
    expect(checkAiReply(offer)).toContain("mentions_price");
  });

  it("allows declining to talk about financing", () => {
    expect(checkAiReply("The team will go over financing questions when they call.")).toEqual([]);
  });

  it("puts the text in the prompt only when configured", () => {
    const base = {
      name: "Acme",
      settings: {
        services: [],
        service_zips: [],
        faq: [],
        tone: "",
        approved_offer_text: "",
        business_hours: { timezone: "America/New_York", weekly: {} },
      },
    } as unknown as PromptTenant;
    expect(buildTenantPrompt(base)).not.toContain("word for word");
    const withOffer = { ...base, settings: { ...base.settings, approved_offer_text: offer } };
    expect(buildTenantPrompt(withOffer)).toContain(offer);
  });
});

describe("conversation history", () => {
  it("maps SMS to alternating turns that start with the lead", () => {
    const messages = toModelMessages([
      { direction: "outbound", sender_type: "system", body: "Welcome", status: "delivered" },
      { direction: "inbound", sender_type: "lead", body: "hi", status: "received" },
      { direction: "inbound", sender_type: "lead", body: "my AC is broken", status: "received" },
      { direction: "outbound", sender_type: "ai", body: "blocked one", status: "blocked" },
      { direction: "outbound", sender_type: "human", body: "Julia here", status: "sent" },
      { direction: "inbound", sender_type: "lead", body: "ok", status: "received" },
    ]);
    expect(messages).toEqual([
      { role: "user", content: "[The conversation started with our messages below.]" },
      { role: "assistant", content: "Welcome" },
      { role: "user", content: "hi\nmy AC is broken" },
      { role: "assistant", content: "[sent by a team member] Julia here" },
      { role: "user", content: "ok" },
    ]);
  });
});

describe("prompt", () => {
  const tenant: PromptTenant = {
    name: "Acme HVAC",
    settings: {
      services: [{ key: "repair", name: "Repair", questions: ["Is it running?"] }],
      service_zips: [],
      faq: [{ topic: "prices", answer: "Never mention prices." }],
      tone: "Friendly.",
      approved_offer_text: "",
      business_hours: {
        timezone: "America/New_York",
        weekly: {
          mon: [{ start: "08:00", end: "15:00" }],
          tue: [],
          wed: [],
          thu: [],
          fri: [],
          sat: [],
          sun: [],
        },
      },
    },
  };
  const lead = {
    first_name: "Maria",
    last_name: null,
    email: null,
    address_line1: null,
    city: null,
    state: null,
    zip: "02101",
    service_type: "repair",
    property_type: "unknown",
    urgency: "unknown",
    stage: "new",
    qualification: {},
  };

  it("keeps the cached tenant block free of lead data and stable", () => {
    const blocks = buildSystemBlocks(tenant, {
      lead,
      openAppointmentRequest: null,
      now: new Date("2026-12-05T03:30:00Z"),
      timezone: "America/New_York",
      nextBusinessOpening: null,
    });
    expect(blocks[0]?.cache_control).toEqual({ type: "ephemeral" });
    expect(blocks[0]?.text).toBe(buildTenantPrompt(tenant));
    expect(blocks[0]?.text).not.toContain("Maria");
    expect(blocks[0]?.text).toContain("not configured yet");
    expect(blocks[1]?.text).toContain("Maria");
    expect(blocks[1]?.cache_control).toBeUndefined();
  });

  it("shows the local time and next opening in the context block", () => {
    const text = buildContextBlock({
      lead,
      openAppointmentRequest: null,
      now: new Date("2026-12-05T03:30:00Z"),
      timezone: "America/New_York",
      nextBusinessOpening: new Date("2026-12-07T13:00:00Z"),
    });
    expect(text).toContain("Friday, December 4");
    expect(text).toContain("Monday, December 7");
  });
});
