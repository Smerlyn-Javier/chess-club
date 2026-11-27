import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "./lib/supabase/env";
export async function proxy(request: NextRequest) {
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
  if (!data.user && /^\/(admin|account)(\/|$)/.test(request.nextUrl.pathname))
    return NextResponse.redirect(new URL("/login", request.url));
  if (data.user && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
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
  matcher: ["/admin/:path*", "/account/:path*", "/api/v1/:path*"],
};
