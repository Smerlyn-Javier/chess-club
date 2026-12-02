import { Live } from "@/components/portal/live";
import { PublicShell } from "@/components/site-shell";
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PublicShell>
      {children}
      {process.env.DATABASE_URL && (
        <Live slug={process.env.CLUB_SLUG || "caribe-media"} />
      )}
    </PublicShell>
  );
}
