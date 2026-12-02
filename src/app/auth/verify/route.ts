import { serverClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
export async function GET(req: Request) {
  const url = new URL(req.url),
    type = url.searchParams.get("type"),
    token_hash = url.searchParams.get("token_hash");
  if ((type === "recovery" || type === "invite") && token_hash) {
    const { error } = await (
      await serverClient()
    ).auth.verifyOtp({ token_hash, type });
    if (!error) redirect("/account/password");
  }
  redirect("/login?error=1");
}
