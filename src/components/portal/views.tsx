import Link from "next/link";
import { Table } from "./table";
import { date, formats, str, list, type Row } from "./data";
import { Chart } from "./chart";
export function PlayerList({
  rows,
  admin = false,
  rank = false,
}: {
  rows: Row[];
  admin?: boolean;
  rank?: boolean;
}) {
  return (
    <Table
      headers={
        rank
          ? ["Jugador", "Posición", "Rating interno"]
          : ["Jugador", "Estado", "Incorporación"]
      }
      rows={rows.map((r) => ({
        href: admin ? "/admin/players/" + r.id : "/players/" + r.slug,
        values: [
          str(r, "name"),
          rank
            ? str(r, "position")
            : r.active === false
              ? "Inactivo"
              : "Activo",
          rank ? str(r, "rating") : date(r.joinedAt),
        ],
      }))}
    />
  );
}
export function Competitions({
  rows,
  admin = false,
}: {
  rows: Row[];
  admin?: boolean;
}) {
  return (
    <Table
      headers={["Torneo", "Formato", "Estado", "Inicio"]}
      rows={rows.map((r) => ({
        href: admin ? "/admin/tournaments/" + r.id : "/tournaments/" + r.slug,
        values: [
          str(r, "name"),
          formats[str(r, "format")] ?? "—",
          formats[str(r, "status")] ?? "—",
          date(r.startsAt),
        ],
      }))}
    />
  );
}
export function MatchTable({ rows, admin = false }: { rows: Row[]; admin?: boolean }) {
  if (!rows.length) return <p className="empty">No hay enfrentamientos pendientes.</p>;
  return (
    <Table
      headers={["Jugador A", "Jugador B", "Torneo", "Ronda", "Fecha"]}
      rows={rows.map((match) => ({
        href: (admin ? "/admin" : "") + "/matches/" + str(match, "id"),
        values: [
          str(match, "whiteName"),
          str(match, "blackName"),
          str(match, "tournamentName"),
          match.stage === "THIRD_PLACE"
            ? "Tercer lugar"
            : match.stage === "PLAYOFF"
              ? "Eliminatoria · Ronda " + str(match, "round")
              : str(match, "round"),
          date(match.scheduledAt, true),
        ],
      }))}
    />
  );
}
export function GameTable({ rows }: { rows: Row[] }) {
  return (
    <Table
      headers={["Blancas", "Negras", "Torneo", "Fecha", "Resultado", "Estado"]}
      rows={rows.map((r) => ({
        href: "/matches/" + str(r, "matchId", str(r, "id")),
        values: [
          str(r, "whiteName"),
          str(r, "blackName"),
          str(r, "tournamentName"),
          date(r.playedAt ?? r.scheduledAt, r.playedAt == null),
          str(r, "result"),
          formats[str(r, "status")] ?? "—",
        ],
      }))}
    />
  );
}
export function Standings({ rows }: { rows: Row[] }) {
  return (
    <Table
      headers={[
        "Jugador",
        "Pos.",
        "Rating",
        "PJ",
        "G",
        "T",
        "P",
        "Puntos",
        "Rendimiento",
        "Forma",
      ]}
      rows={rows.map((r) => ({
        values: [
          str(r, "name", str(r, "playerName")),
          ...[
            "position",
            "rating",
            "played",
            "wins",
            "draws",
            "losses",
            "points",
          ].map((k) => str(r, k)),
          String(Math.round(Number(r.performance) * 100)) + "%",
          Array.isArray(r.form) ? r.form.join(" · ") : "—",
        ],
      }))}
    />
  );
}
export function Bracket({
  rows,
  names = {},
  admin = false,
}: {
  rows: Row[];
  names?: Record<string, string>;
  admin?: boolean;
}) {
  return rows.length ? (
    <div className="bracket">
      {rows.map((r) => (
        <section key={str(r, "id")}>
          <h3>
            {r.stage === "THIRD_PLACE"
              ? "Tercer lugar"
              : "Ronda " + str(r, "number")}
          </h3>
          {list(r.matches).map((m) => (
            <article key={str(m, "id")}>
              <Link href={(admin ? "/admin/matches/" : "/matches/") + m.id}>
                {names[str(m, "playerA")] ?? str(m, "whiteName")}
                <br />
                {names[str(m, "playerB")] ?? str(m, "blackName")}
              </Link>
            </article>
          ))}
        </section>
      ))}
    </div>
  ) : (
    <p className="empty">Aún no hay eliminatorias generadas.</p>
  );
}
const statsLabels: Record<string, string> = {
  players: "Jugadores",
  games: "Partidas",
  tournaments: "Torneos",
  completed: "Completadas",
  scheduled: "Programadas",
  pending: "Pendientes",
  confirmed: "Confirmadas",
  total: "Partidas",
  wins: "Victorias",
  draws: "Tablas",
  losses: "Derrotas",
  currentWinStreak: "Racha actual",
  bestWinStreak: "Mejor racha",
  whiteWins: "Victorias con blancas",
  blackWins: "Victorias con negras",
  winRate: "Tasa de victorias",
  scorePercentage: "Puntuación porcentual",
  ratingDifference: "Diferencia de rating",
  expectedScore: "Puntuación esperada ELO",
};
export function Stats({ data }: { data: Row }) {
  const entries = Object.entries(data).filter(
    ([k, v]) => k in statsLabels && typeof v === "number",
  );
  const chart = entries.filter(([k]) =>
    ["wins", "losses", "draws", "whiteWins", "blackWins"].includes(k),
  );
  return (
    <div className="stack">
      <div className="auto-grid">
        {entries.map(([k, v]) => (
          <div className="metric" key={k}>
            <div>
              <span>{statsLabels[k]}</span>
              <b>
                {k === "winRate" || k === "expectedScore"
                  ? Math.round(Number(v) * 100) + "%"
                  : k === "scorePercentage"
                    ? Number(v).toFixed(1) + "%"
                    : String(v)}
              </b>
            </div>
          </div>
        ))}
      </div>
      {chart.length > 0 && (
        <Chart
          data={chart.map(([k, v]) => ({
            name: statsLabels[k],
            value: Number(v),
          }))}
        />
      )}
    </div>
  );
}
