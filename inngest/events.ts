import { eventType } from "inngest";
import { z } from "zod";

/** Typed Inngest events. Payloads carry ids only — never phone numbers or message text. */

export const leadCreated = eventType("lead/created", {
  schema: z.object({
    tenantId: z.uuid(),
    leadId: z.uuid(),
    sourceId: z.uuid().nullable(),
  }),
});

export const inboundSmsReceived = eventType("sms/inbound.received", {
  schema: z.object({
    tenantId: z.uuid(),
    leadId: z.uuid(),
    conversationId: z.uuid(),
    messageId: z.uuid(),
  }),
});
