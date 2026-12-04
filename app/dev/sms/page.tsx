import { notFound } from "next/navigation";
import { devToolsEnabled } from "@/lib/dev";
import { SmsSimulator } from "./simulator";

export const metadata = { title: "SMS simulator — H SCALE (dev)" };

/** Local SMS simulator: play the lead, see what the system sends back. Dev only. */
export default function SmsSimulatorPage() {
  if (!devToolsEnabled()) notFound();
  return <SmsSimulator />;
}
