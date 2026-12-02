import { serverClient } from "@/lib/supabase/server";
import { cache } from "react";

export const currentUser = cache(async () => {
  const { data } = await (await serverClient()).auth.getUser();
  return data.user;
});
