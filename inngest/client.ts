import { Inngest } from "inngest";

/**
 * Single Inngest client for the app.
 * Local dev: INNGEST_DEV=1 points it to the dev server (npm run dev:inngest).
 * Production: INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY come from the Vercel integration.
 */
export const inngest = new Inngest({ id: "h-scale" });
