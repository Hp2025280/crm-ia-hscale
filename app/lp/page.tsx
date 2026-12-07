import type { Metadata } from "next";
import { LandingView, landingMetadata } from "./landing-view";

// Resolved per request from the Host header.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  return landingMetadata(null);
}

export default function DefaultLandingPage() {
  return <LandingView slug={null} />;
}
