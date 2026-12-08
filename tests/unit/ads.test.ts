import { describe, expect, it } from "vitest";
import { buildIngestRequest, normalizeEmail, sha256Hex } from "@/lib/ads/data-manager";
import { parseGoogleAdsSettings } from "@/lib/ads/settings";
import { normalizeHost } from "@/lib/landing/pages";
import { parseAttribution } from "@/lib/leads/form";

describe("Data Manager request", () => {
  it("normalizes emails the way Google expects", () => {
    expect(normalizeEmail("  John.Smith+ads@Gmail.com ")).toBe("johnsmith@gmail.com");
    expect(normalizeEmail("Jane.Doe+x@example.com")).toBe("jane.doe+x@example.com");
  });

  it("builds a hashed, deduplicated click conversion", () => {
    const request = buildIngestRequest(
      { customerId: "123-456-7890", loginCustomerId: "", conversionActionId: "987654" },
      [
        {
          transactionId: "lead-1:won",
          occurredAt: "2026-12-07T15:00:00Z",
          click: { gclid: "abc", gbraid: "ignored" },
          valueCents: 1_250_050,
          phoneE164: "+16175550147",
          email: "Dana@Example.com",
        },
      ],
    );
    expect(request.destinations).toEqual([
      {
        operatingAccount: { accountType: "GOOGLE_ADS", accountId: "1234567890" },
        productDestinationId: "987654",
      },
    ]);
    expect(request.encoding).toBe("HEX");
    expect(request.events[0]).toEqual({
      adIdentifiers: { gclid: "abc" },
      eventTimestamp: "2026-12-07T15:00:00.000Z",
      transactionId: "lead-1:won",
      conversionValue: 12500.5,
      currency: "USD",
      eventSource: "WEB",
      userData: {
        userIdentifiers: [
          { emailAddress: sha256Hex("dana@example.com") },
          { phoneNumber: sha256Hex("+16175550147") },
        ],
      },
    });
    expect(JSON.stringify(request)).not.toContain("5550147");
  });

  it("omits the value when there is none and uses gbraid without gclid", () => {
    const [event] = buildIngestRequest({ customerId: "1", conversionActionId: "2" }, [
      {
        transactionId: "x:qualified",
        occurredAt: "2026-12-07T15:00:00Z",
        click: { gbraid: "g" },
        valueCents: null,
        phoneE164: "+16175550147",
        email: null,
      },
    ]).events;
    expect(event?.adIdentifiers).toEqual({ gbraid: "g" });
    expect(event).not.toHaveProperty("conversionValue");
    expect(event?.userData.userIdentifiers).toHaveLength(1);
  });

  it("reads partial tenant settings", () => {
    expect(parseGoogleAdsSettings({ tag_id: "AW-1", customer_id: "" })).toMatchObject({
      tag_id: "AW-1",
      customer_id: undefined,
      conversion_actions: {},
    });
    expect(parseGoogleAdsSettings({ tag_id: "GTM-1" })).toBeNull();
  });
});

describe("attribution", () => {
  it("keeps valid fields and drops malformed ones instead of rejecting the lead", () => {
    expect(
      parseAttribution({
        gclid: "Cj0KCQ_abc-123",
        utm_campaign: " heat-pumps ",
        wbraid: "bad value with spaces",
        landing_url: "not a url",
        first_name: "Dana",
      }),
    ).toEqual({ gclid: "Cj0KCQ_abc-123", utm_campaign: "heat-pumps" });
    expect(parseAttribution({ first_name: "Dana" })).toBeNull();
  });

  it("normalizes landing hosts", () => {
    expect(normalizeHost("Go.HighFlowHVAC.com:443")).toBe("go.highflowhvac.com");
    expect(normalizeHost("bad host/x")).toBeNull();
    expect(normalizeHost(null)).toBeNull();
  });
});
