import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (
    code &&
    !(await (await serverClient()).auth.exchangeCodeForSession(code)).error
  )
    return NextResponse.redirect(new URL("/account", url));
  return NextResponse.redirect(new URL("/login?error=1", url));
}
