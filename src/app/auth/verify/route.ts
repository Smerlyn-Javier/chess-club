import { serverClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
export async function GET(req: Request) {
  const url = new URL(req.url),
    type = url.searchParams.get("type"),
    token_hash = url.searchParams.get("token_hash");
  if ((type === "recovery" || type === "invite") && token_hash) {
    const { error } = await (
      await serverClient()
    ).auth.verifyOtp({ token_hash, type });
    if (!error) return NextResponse.redirect(new URL("/account", url));
  }
  return NextResponse.redirect(new URL("/login?error=1", url));
}
