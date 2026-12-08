import type { Metadata } from "next";
import { LandingView, landingMetadata } from "../landing-view";

// Resolved per request from the Host header.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/lp/[slug]">): Promise<Metadata> {
  return landingMetadata((await params).slug);
}

export default async function LandingPage({ params }: PageProps<"/lp/[slug]">) {
  return <LandingView slug={(await params).slug} />;
}
