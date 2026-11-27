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
    <section className="panel">
      <div className="section-head">
        <h2>{title}</h2>
        <Link href={url}>Ver todo ↗</Link>
      </div>
      {children}
    </section>
  );
}
function Games({ rows, empty }: { rows: Row[]; empty: string }) {
  return rows.length ? (
    rows.slice(0, 4).map((g) => (
      <Link
        className="row"
        key={str(g, "id")}
        href={"/matches/" + str(g, "matchId")}
      >
        <span>
          {str(g, "whiteName")} · {str(g, "blackName")}
          <small style={{ display: "block" }}>{str(g, "tournamentName")}</small>
        </span>
        <strong>{str(g, "result", date(g.scheduledAt))}</strong>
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
    ? await Promise.allSettled(
        [
          "rankings",
          "tournaments",
          "calendar",
          "games",
          "seasons",
          "statistics",
        ].map((path) => get(path, { limit: "100" })),
      )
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
      <div className="grid metrics">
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
      <div className="grid">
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
        <Box title="Próximos encuentros" url="/calendar">
          <Games
            rows={(calendar ?? [])
              .filter(
                (g) =>
                  g.scheduledAt &&
                  new Date(String(g.scheduledAt)).getTime() >= Date.now(),
              )
              .sort(
                (a, b) =>
                  Date.parse(String(a.scheduledAt)) -
                  Date.parse(String(b.scheduledAt)),
              )}
            empty="No hay encuentros programados."
          />
        </Box>
      </div>
      <div className="grid" style={{ marginTop: 18 }}>
        <Box title="Últimos resultados" url="/matches">
          <Games
            rows={(games ?? [])
              .filter((g) =>
                ["COMPLETED", "RESULT_CONFIRMED"].includes(String(g.status)),
              )
              .sort(
                (a, b) =>
                  Date.parse(String(b.playedAt)) -
                  Date.parse(String(a.playedAt)),
              )}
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
