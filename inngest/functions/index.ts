import { uploadAdConversions } from "@/inngest/functions/ad-conversions";
import { aiReply } from "@/inngest/functions/ai-reply";
import { inboundSmsAlert } from "@/inngest/functions/inbound-sms";
import { newLead } from "@/inngest/functions/new-lead";

/** Every Inngest function must be registered here (served by /api/inngest). */
export const functions = [newLead, inboundSmsAlert, aiReply, uploadAdConversions];
