"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
export function Live({ slug }: { slug: string }) {
  const router = useRouter();
  useEffect(() => {
    const client = browserClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = client
      .channel("scoreboard-" + slug)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "club_updates",
          filter: "club_slug=eq." + slug,
        },
        () => {
          clearTimeout(timer);
          timer = setTimeout(() => router.refresh(), 250);
        },
      )
      .subscribe();
    return () => {
      clearTimeout(timer);
      void client.removeChannel(channel);
    };
  }, [router, slug]);
  return null;
}
