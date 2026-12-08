import type { Metadata } from "next";
import { PublicView, publicMetadata } from "../public-view";

// Resolved per request from the Host header.
export const instant = false;

export const metadata: Metadata = { ...publicMetadata, title: "Call me back" };

export default function CallbackPage({ searchParams }: PageProps<"/lp/callback">) {
  return <PublicView kind="callback" searchParams={searchParams} />;
}
