"use client";

import { useActionState } from "react";
import { type LeadFormState, updateLead } from "@/app/(painel)/_actions/leads";
import { useI18n } from "@/components/panel/i18n-provider";
import { inputClass } from "@/components/panel/styles";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Values = {
  first_name: string;
  last_name: string;
  email: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  zip: string;
  service_type: string;
  urgency: string;
  property_type: string;
  stage: string;
  lost_reason: string;
  notes: string;
  deal_value: string;
};

export function LeadForm({ leadId, values }: { leadId: string; values: Values }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<LeadFormState, FormData>(
    updateLead.bind(null, leadId),
    { status: "idle" },
  );
  const invalid = (name: string) => state.status === "invalid" && state.fields?.includes(name);

  const text = (name: keyof Values, text: string, className?: string, props = {}) => (
    <label className={cn("block text-xs font-medium text-muted-foreground", className)}>
      {text}
      <input
        name={name}
        defaultValue={values[name]}
        aria-invalid={invalid(name) || undefined}
        className={inputClass}
        {...props}
      />
    </label>
  );
  const select = (name: keyof Values, text: string, options: Record<string, string>) => (
    <label className="block text-xs font-medium text-muted-foreground">
      {text}
      <select name={name} defaultValue={values[name]} className={inputClass}>
        {Object.entries(options).map(([value, optionLabel]) => (
          <option key={value} value={value}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    // key: re-mount with fresh defaults when the server data changes (e.g. the AI filled a field).
    <form key={JSON.stringify(values)} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {text("first_name", t.lead.firstName)}
        {text("last_name", t.lead.lastName)}
      </div>
      {text("email", t.lead.email, undefined, { type: "email" })}
      {text("address_line1", t.lead.address)}
      <div className="grid grid-cols-[2fr_1fr] gap-3">
        {text("address_line2", t.lead.address2)}
        {text("city", t.lead.city)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {text("state", t.lead.state, undefined, { maxLength: 2 })}
        {text("zip", t.lead.zip, undefined, { inputMode: "numeric", maxLength: 10 })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {select("service_type", t.lead.service, t.service)}
        {select("urgency", t.lead.urgency, t.urgency)}
        {select("property_type", t.lead.property, t.property)}
        {select("stage", t.lead.stage, t.stage)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {text("deal_value", t.lead.dealValue, undefined, {
          inputMode: "decimal",
          placeholder: "0.00",
          maxLength: 15,
        })}
        {text("lost_reason", t.lead.lostReason)}
      </div>
      {invalid("deal_value") && <p className="text-xs text-bad">{t.lead.dealValueRequired}</p>}
      <label className="block text-xs font-medium text-muted-foreground">
        {t.lead.notes}
        <textarea
          name="notes"
          defaultValue={values.notes}
          rows={4}
          maxLength={10000}
          placeholder={t.lead.notesHint}
          className={inputClass}
        />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {t.common.save}
        </Button>
        {state.status === "saved" && !pending && (
          <span className="text-sm text-good">{t.common.saved}</span>
        )}
        {state.status === "invalid" && <span className="text-sm text-bad">{t.lead.invalid}</span>}
        {state.status === "error" && <span className="text-sm text-bad">{t.common.error}</span>}
      </div>
    </form>
  );
}
