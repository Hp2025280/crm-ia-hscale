import { Suspense } from "react";
import { ViewLoading } from "@/components/plenum/splash";
import { getPanelContext } from "@/lib/panel/session";
import { PlaybookView } from "./playbook-view";

export const metadata = { title: "Sales Playbook — Plenum" };

export default function PlaybookPage() {
  return (
    <Suspense fallback={<ViewLoading />}>
      <Playbook />
    </Suspense>
  );
}

/** Every role sees the playbook. The content is static; progress lives on the device. */
async function Playbook() {
  const ctx = await getPanelContext();
  return <PlaybookView company={ctx.tenant.name} />;
}
