import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") || "";

  // Enforce hidden Dooper Admin path
  if (pathname.startsWith("/_d")) {
    const allowedPath = env.DOOPER_ADMIN_PATH || "/_d/super-secret-dooper-9x7k2m";
    if (!pathname.startsWith(allowedPath)) {
      return NextResponse.rewrite(new URL("/404-not-found", request.url), {
        status: 404,
      });
    }

    if (env.DOOPER_ADMIN_ALLOWED_IPS) {
      const allowedIps = env.DOOPER_ADMIN_ALLOWED_IPS.split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const clientIp =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.ip ||
        "";
      if (allowedIps.length > 0 && clientIp && !allowedIps.includes(clientIp)) {
        return NextResponse.rewrite(new URL("/404-not-found", request.url), {
          status: 404,
        });
      }
    }
  }

  const requestHeaders = new Headers(request.headers);
  const rootDomain = env.NEXT_PUBLIC_ROOT_DOMAIN || "collegeos.in";
  const cleanHost = host.split(":")[0].toLowerCase();

  if (cleanHost.endsWith(`.${rootDomain}`)) {
    const slug = cleanHost.slice(0, -(rootDomain.length + 1));
    if (slug && slug !== "www" && slug !== "app") {
      requestHeaders.set("x-tenant-slug", slug);
    }
  } else if (
    cleanHost !== "localhost" &&
    cleanHost !== "127.0.0.1" &&
    cleanHost !== rootDomain
  ) {
    requestHeaders.set("x-tenant-domain", cleanHost);
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (pathname.startsWith("/_d")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
