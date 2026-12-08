import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { publicEnv } from "@/lib/env";

/**
 * Keeps the panel's Supabase session fresh (rewrites the auth cookies when the access token is
 * refreshed) and sends signed-out visitors to /login. Pages still check the session themselves
 * (lib/panel/session.ts): this is a convenience, not the security boundary.
 */
export async function proxy(request: NextRequest) {
  const env = publicEnv();

  // Ad landing pages live on the tenants' own hosts (e.g. go.highflowhvac.com). Everything on
  // those hosts is served from /lp; the page resolves the tenant from the Host header.
  if (!isAppHost(request.headers.get("host"), env.NEXT_PUBLIC_APP_URL)) {
    const url = request.nextUrl.clone();
    url.pathname = `/lp${request.nextUrl.pathname === "/" ? "" : request.nextUrl.pathname}`;
    return NextResponse.rewrite(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Do not put code between createServerClient and getUser(): it refreshes the session.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !request.nextUrl.pathname.startsWith("/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

/** Hosts that serve the panel. Any other host is treated as a landing page domain. */
function isAppHost(host: string | null, appUrl: string): boolean {
  if (!host) return true;
  const name = host.toLowerCase().replace(/:\d+$/, "");
  return (
    host.toLowerCase() === new URL(appUrl).host ||
    name === "localhost" ||
    name === "127.0.0.1" ||
    name.endsWith(".vercel.app")
  );
}

export const config = {
  // Panel pages only. Webhooks, Inngest, the lead form API and dev tools are excluded.
  matcher: [
    "/((?!api|auth/confirm|dev|monitoring|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
