import { serverClient } from "@/lib/supabase/server";
export async function currentUser() {
  const { data } = await (await serverClient()).auth.getUser();
  return data.user;
}
