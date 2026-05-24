import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function ensureRequestId(request: NextRequest, response: NextResponse): NextResponse {
  if (!request.headers.get("x-request-id")) {
    const requestId = crypto.randomUUID();
    // Forward the ID upstream (so route handlers can read it from the request)
    request.headers.set("x-request-id", requestId);
    // Echo it back on the response so clients can correlate
    response.headers.set("x-request-id", requestId);
  } else {
    response.headers.set("x-request-id", request.headers.get("x-request-id")!);
  }
  return response;
}

// Public paths that do not require authentication.
const PUBLIC_PATHS = ["/sign-in", "/sign-up", "/callback"];

export async function middleware(request: NextRequest) {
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
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    // Preserve the original destination so we can redirect back after login.
    url.searchParams.set("next", pathname);
    return ensureRequestId(request, NextResponse.redirect(url));
  }

  // If already signed in, redirect away from auth pages to dashboard.
  if (user && isPublic && pathname !== "/callback") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return ensureRequestId(request, NextResponse.redirect(url));
  }

  return ensureRequestId(request, supabaseResponse);
}

export const config = {
  matcher: [
    // Run on all routes except Next.js internals and static files.
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
