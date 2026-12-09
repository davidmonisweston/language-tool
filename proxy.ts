import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function ensureRequestId(request: NextRequest, response: NextResponse): NextResponse {
  if (!request.headers.get("x-request-id")) {
    const requestId = crypto.randomUUID();
    request.headers.set("x-request-id", requestId);
    response.headers.set("x-request-id", requestId);
  } else {
    response.headers.set("x-request-id", request.headers.get("x-request-id")!);
  }
  return response;
}

// Auth pages: logged-in users are redirected away from these.
const AUTH_PAGES = ["/sign-in", "/sign-up", "/callback"];

// Public paths: accessible without authentication.
// "/dev-login" is a dev-only sign-in helper; its route handler self-gates to
// non-production (404s otherwise), so listing it here is safe.
// "/api/cron/" endpoints authenticate via CRON_SECRET rather than a user session.
const PUBLIC_PREFIXES = [...AUTH_PAGES, "/c/", "/o/", "/dev-login", "/api/cron/"];

function captureAttributionCookies(request: NextRequest, response: NextResponse): void {
  const { pathname, searchParams } = request.nextUrl;

  // Persist ?ref=<code> for attribution across the signup flow (24h).
  const ref = searchParams.get("ref");
  if (ref) {
    response.cookies.set("_dpl_ref", ref, { maxAge: 86400, path: "/", sameSite: "lax" });
  }

  // Record which landing page the user arrived on.
  if (pathname.startsWith("/c/") || pathname.startsWith("/o/")) {
    const parts = pathname.split("/").filter(Boolean);
    const type = parts[0] === "c" ? "cohort" : "org";
    const slug = parts[1];
    if (slug) {
      response.cookies.set(
        "_dpl_landing",
        JSON.stringify({ type, slug }),
        { maxAge: 86400, path: "/", sameSite: "lax" }
      );
    }
  }
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — must be called on every request so tokens stay fresh.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isPublic = PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
  const isAuthPage = AUTH_PAGES.some((p) => pathname.startsWith(p));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.searchParams.set("next", pathname);
    return ensureRequestId(request, NextResponse.redirect(url));
  }

  // Logged-in users visiting auth pages land on dashboard instead.
  if (user && isAuthPage && pathname !== "/callback") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return ensureRequestId(request, NextResponse.redirect(url));
  }

  captureAttributionCookies(request, supabaseResponse);
  return ensureRequestId(request, supabaseResponse);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
