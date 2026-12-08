import { Suspense } from "react";

// Landing pages are resolved per request from the Host header: no static shell.
export const instant = false;

export default function LandingLayout({ children }: LayoutProps<"/lp">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <div className="min-h-screen bg-background text-foreground">{children}</div>
    </Suspense>
  );
}
