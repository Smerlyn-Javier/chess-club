import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Crown,
  Trophy,
  Users,
  Swords,
  ListOrdered,
} from "lucide-react";
import {
  date,
  formats,
  get,
  list,
  record,
  str,
  type Row,
} from "@/components/portal/data";
export const dynamic = "force-dynamic";
function Box({
  title,
  url,
  children,
}: {
  title: string;
  url: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="panel gap-0">
      <CardHeader className="section-head px-0">
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <Link href={url}>Ver todo ↗</Link>
      </CardHeader>
      <CardContent className="px-0">{children}</CardContent>
    </Card>
  );
}
function Games({ rows, empty }: { rows: Row[]; empty: string }) {
  return rows.length ? (
    rows.slice(0, 4).map((g) => (
      <Link
        className="row"
        key={str(g, "id")}
        href={"/matches/" + str(g, "matchId", str(g, "id"))}
      >
        <span>
          {str(g, "whiteName")} · {str(g, "blackName")}
          <small style={{ display: "block" }}>{str(g, "tournamentName")}</small>
        </span>
        <strong>{str(g, "result", date(g.scheduledAt, true))}</strong>
      </Link>
    ))
  ) : (
    <p className="empty">
      <CalendarDays />
      {empty}
    </p>
  );
}
export default async function Home() {
  const data = process.env.DATABASE_URL
    ? await Promise.allSettled([
        get("rankings", { limit: "5" }),
        get("tournaments", { limit: "100" }),
        get("matches", { limit: "4", upcoming: "1" }),
        get("games", { limit: "4", status: "COMPLETED" }),
        get("seasons", { limit: "100" }),
        get("statistics"),
      ])
    : [];
  const values = data.map((x) => (x.status === "fulfilled" ? x.value : null));
  const [rankings, tournaments, calendar, games, seasons] = values.map(list);
  const stats = record(values[5]);
  const ready = data.length > 0 && data.every((x) => x.status === "fulfilled");
  const active = tournaments?.find((t) => t.status === "IN_PROGRESS");
  const season = seasons?.find(
    (s) =>
      Date.parse(String(s.startsAt)) <= Date.now() &&
      Date.parse(String(s.endsAt)) >= Date.now(),
  );
  const metrics = [
    [Users, "Jugadores", stats.players],
    [Trophy, "Torneos", stats.tournaments],
    [Swords, "Partidas", stats.games],
    [Crown, "Líder del ranking", rankings?.[0]?.name],
  ] as const;
  return (
    <>
      <section className="hero">
        <span className="eyebrow">PORTAL DEL CLUB</span>
        <h1>
          Caribe Media
          <br />
          Chess Club
        </h1>
        <p>
          {season
            ? str(season, "name")
            : "Competiciones, jugadores y resultados del club."}
        </p>
        <Link
          className="btn"
          href={active ? "/tournaments/" + active.slug : "/tournaments"}
        >
          {active ? "Ver torneo en curso" : "Explorar torneos"}{" "}
          <ArrowUpRight size={17} />
        </Link>
      </section>
      <div className="auto-grid metrics">
        {metrics.map(([Icon, label, value]) => (
          <div className="metric" key={label}>
            <Icon size={24} />
            <div>
              <span>{label}</span>
              <b>
                {typeof value === "number" || typeof value === "string"
                  ? value
                  : "—"}
              </b>
            </div>
          </div>
        ))}
      </div>
      {!ready && (
        <p className="notice" style={{ marginBottom: 18 }}>
          Los datos oficiales del club están temporalmente fuera de línea.
        </p>
      )}
      <div className="auto-grid">
        <Box title="Ranking del club" url="/rankings">
          {rankings?.length ? (
            rankings.slice(0, 5).map((r) => (
              <Link
                key={str(r, "id")}
                className="row"
                href={"/players/" + r.slug}
              >
                <b>{str(r, "position")}</b>
                <span>{str(r, "name")}</span>
                <strong>{str(r, "rating")}</strong>
              </Link>
            ))
          ) : (
            <p className="empty">
              <ListOrdered />
              Aún no hay posiciones publicadas.
            </p>
          )}
        </Box>
        <Box title="Próximos encuentros" url="/matches?upcoming=1">
          <Games rows={calendar ?? []} empty="No hay enfrentamientos pendientes." />
        </Box>
      </div>
      <div className="auto-grid" style={{ marginTop: 18 }}>
        <Box title="Últimos resultados" url="/matches">
          <Games
            rows={games ?? []}
            empty="Aún no hay resultados confirmados."
          />
        </Box>
        <Box title="Competiciones" url="/tournaments">
          {tournaments?.length ? (
            tournaments.slice(0, 4).map((t) => (
              <Link
                className="row"
                key={str(t, "id")}
                href={"/tournaments/" + t.slug}
              >
                <span>
                  {str(t, "name")}
                  <small style={{ display: "block" }}>
                    {formats[str(t, "format")]}
                  </small>
                </span>
                <ChevronRight size={16} />
              </Link>
            ))
          ) : (
            <p className="empty">
              <Trophy />
              Aún no hay torneos publicados.
            </p>
          )}
        </Box>
      </div>
    </>
  );
}
