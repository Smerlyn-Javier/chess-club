import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "./lib/supabase/env";
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const protectedPage = /^\/(admin|account)(\/|$)/.test(pathname);
  const api = /^\/api\/v1(\/|$)/.test(pathname);
  const { url, key } = publicEnv();
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const cookie of values)
          request.cookies.set(cookie.name, cookie.value);
        response = NextResponse.next({ request });
        for (const cookie of values)
          response.cookies.set(cookie.name, cookie.value, cookie.options);
      },
    },
  });
  const { data } = await client.auth.getUser();
  if (!data.user && protectedPage)
    return NextResponse.redirect(new URL("/login", request.url));
  if (
    data.user &&
    (protectedPage || api) &&
    !["GET", "HEAD", "OPTIONS"].includes(request.method)
  ) {
    const { withinWriteQuota } = await import("./lib/permissions/quota");
    if (!(await withinWriteQuota(data.user.id)))
      return NextResponse.json(
        { error: { message: "Demasiadas solicitudes." } },
        { status: 429, headers: { "Retry-After": "60" } },
      );
  }
  return response;
}
export const config = {
  matcher: [
    "/",
    "/players/:path*",
    "/rankings",
    "/tournaments/:path*",
    "/matches/:path*",
    "/calendar",
    "/statistics",
    "/compare",
    "/hall-of-fame",
    "/login",
    "/admin/:path*",
    "/account/:path*",
    "/api/v1/:path*",
  ],
};
