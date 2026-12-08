import { inngest } from "@/inngest/client";
import { parseServiceAccount } from "@/lib/ads/data-manager";
import { uploadPendingConversions } from "@/lib/ads/upload";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { serverEnv } from "@/lib/env";

/**
 * Every 15 minutes: send queued Google Ads offline conversions (qualified, visit confirmed, won).
 * Rows are queued by a database trigger when an ad-attributed lead changes stage.
 */
export const uploadAdConversions = inngest.createFunction(
  {
    id: "upload-ad-conversions",
    triggers: [{ cron: "*/15 * * * *" }],
    concurrency: { limit: 1 },
  },
  async ({ step }) => {
    const env = serverEnv();
    if (!env.GOOGLE_DATA_MANAGER_SERVICE_ACCOUNT_JSON) {
      return { skipped: "GOOGLE_DATA_MANAGER_SERVICE_ACCOUNT_JSON is not set" };
    }
    return step.run("upload", async () =>
      uploadPendingConversions(
        createSupabaseAdminClient(),
        parseServiceAccount(env.GOOGLE_DATA_MANAGER_SERVICE_ACCOUNT_JSON!),
        { validateOnly: env.GOOGLE_DATA_MANAGER_VALIDATE_ONLY === "1" },
      ),
    );
  },
);
