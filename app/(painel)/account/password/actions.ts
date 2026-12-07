"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getPanelContext } from "@/lib/panel/session";

export type PasswordState = { error: "short" | "mismatch" | "failed" | null };

export async function setPassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: "mismatch" };
  if (!z.string().min(10).max(200).safeParse(password).success) return { error: "short" };
  const ctx = await getPanelContext();
  const { error } = await ctx.db.auth.updateUser({ password });
  if (error) return { error: "failed" };
  redirect("/");
}
