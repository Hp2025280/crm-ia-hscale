import { inngest } from "@/inngest/client";
import { inboundSmsReceived } from "@/inngest/events";
import { getAiClient } from "@/lib/ai/client";
import { processInbound } from "@/lib/ai/process-inbound";
import { createSupabaseAdminClient } from "@/lib/db/admin";

/**
 * Lead texted: emergency check, classification and (out of hours) the AI reply.
 *
 * debounce: waits 20s after the LAST message of a burst, so "hi" + "my AC is broken" + "it's
 * hot" get one answer. concurrency: never two AI turns at once for the same conversation.
 */
export const aiReply = inngest.createFunction(
  {
    id: "ai-reply",
    triggers: [inboundSmsReceived],
    debounce: { key: "event.data.conversationId", period: "20s", timeout: "2m" },
    concurrency: { key: "event.data.conversationId", limit: 1 },
    retries: 2,
  },
  async ({ event, step }) => {
    const { tenantId, leadId, conversationId } = event.data;
    return step.run("process-inbound", () =>
      processInbound(createSupabaseAdminClient(), getAiClient, {
        tenantId,
        leadId,
        conversationId,
      }),
    );
  },
);
