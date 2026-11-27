import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "./env";
export function browserClient() {
  const { url, key } = publicEnv();
  return createBrowserClient(url, key);
}
