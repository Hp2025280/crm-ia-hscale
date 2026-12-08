"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createSupabaseBrowserClient } from "@/lib/db/browser";

const TABLES = [
  "messages",
  "conversations",
  "leads",
  "call_tasks",
  "staff_alerts",
  "handoffs",
  "appointment_requests",
  "tasks",
] as const;

/**
 * Re-renders the current page when any of the company's panel data changes (new SMS, AI
 * reply, alert, call task…). Realtime applies RLS, and we also filter by tenant.
 */
export function RealtimeRefresh({ tenantId }: { tenantId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };

    let channel = supabase.channel(`panel:${tenantId}`);
    for (const table of TABLES) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `tenant_id=eq.${tenantId}` },
        schedule,
      );
    }
    channel.subscribe();

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [router, tenantId]);

  return null;
}
