import { describe, expect, it } from "vitest";
import { assessLeadSpam, isAutomatedUserAgent, spamSignalsOf } from "@/lib/leads/spam";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const FACEBOOK_IN_APP =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0.0]";
const CUBOT_PHONE =
  "Mozilla/5.0 (Linux; Android 13; CUBOT KINGKONG 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

describe("automated user agents", () => {
  it.each([
    "Lightpanda/1.0",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
    "python-requests/2.32.3",
    "curl/8.7.1",
    "Wget/1.21.4",
    "Go-http-client/2.0",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Scrapy/2.11 (+https://scrapy.org)",
    "",
    "   ",
  ])("%j is automated", (ua) => expect(isAutomatedUserAgent(ua)).toBe(true));

  it.each([CHROME, IPHONE, FACEBOOK_IN_APP, CUBOT_PHONE])("real browser is not automated", (ua) =>
    expect(isAutomatedUserAgent(ua)).toBe(false),
  );

  it("a missing user agent (not sent by the site) is not suspicious", () => {
    expect(isAutomatedUserAgent(null)).toBe(false);
    expect(isAutomatedUserAgent(undefined)).toBe(false);
  });
});

describe("assessLeadSpam", () => {
  const serviceZips = ["02601", "02360"];

  it("flags the bot lead from outside the area (real case: Lightpanda, ZIP 10001)", () => {
    expect(assessLeadSpam({ userAgent: "Lightpanda/1.0", zip: "10001", serviceZips })).toEqual([
      "automated_browser",
      "zip_outside_area",
    ]);
  });

  it("a real visitor inside the area has no signals", () => {
    expect(assessLeadSpam({ userAgent: CHROME, zip: "02601", serviceZips })).toEqual([]);
    expect(assessLeadSpam({ userAgent: IPHONE, zip: "02601-1234", serviceZips })).toEqual([]);
  });

  it("ZIP outside the area is flagged only when the tenant has a ZIP list", () => {
    expect(assessLeadSpam({ userAgent: CHROME, zip: "10001", serviceZips })).toEqual([
      "zip_outside_area",
    ]);
    expect(assessLeadSpam({ userAgent: CHROME, zip: "10001", serviceZips: [] })).toEqual([]);
  });

  it("no ZIP on the form is not a signal", () => {
    expect(assessLeadSpam({ userAgent: CHROME, zip: undefined, serviceZips })).toEqual([]);
  });
});

describe("spamSignalsOf", () => {
  it("reads known signals and drops anything else", () => {
    expect(
      spamSignalsOf({ form_message: "hi", spam_signals: ["zip_outside_area", "made_up", 3] }),
    ).toEqual(["zip_outside_area"]);
  });

  it.each([null, undefined, "x", [], {}, { spam_signals: "automated_browser" }])(
    "%j has no signals",
    (q) => expect(spamSignalsOf(q)).toEqual([]),
  );
});
