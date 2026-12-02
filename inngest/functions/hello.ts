import { eventType } from "inngest";
import { z } from "zod";
import { inngest } from "@/inngest/client";

/** Smoke test for the Inngest wiring (Phase 0). Remove once real functions exist. */
export const helloEvent = eventType("app/hello", {
  schema: z.object({ name: z.string().min(1) }),
});

export const hello = inngest.createFunction(
  { id: "hello", triggers: [helloEvent] },
  async ({ event, step }) => {
    const greeting = await step.run("build-greeting", () => `Hello, ${event.data.name}`);
    return { greeting };
  },
);
