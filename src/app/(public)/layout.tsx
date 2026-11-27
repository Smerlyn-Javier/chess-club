import { Live } from "@/components/portal/live";
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      {process.env.DATABASE_URL && (
        <Live slug={process.env.CLUB_SLUG || "caribe-media"} />
      )}
    </>
  );
}
