import "server-only";

import { serverEnv } from "@/lib/env";

/** Local-only developer tools (SMS simulator). Never available in a production build. */
export function devToolsEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return serverEnv().SMS_PROVIDER === "simulator";
}
