import type { Metadata } from "next";
import { PublicView, publicMetadata } from "../public-view";

// Resolved per request from the Host header.
export const instant = false;

export const metadata: Metadata = { ...publicMetadata, title: "Book a visit" };

export default function BookPage({ searchParams }: PageProps<"/lp/book">) {
  return <PublicView kind="book" searchParams={searchParams} />;
}
