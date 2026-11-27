import { get, list, record, str, date, type Row, formats } from "./data";
import { Chart } from "./chart";
import { Stats, GameTable } from "./views";
import { Table } from "./table";
import Link from "next/link";
export async function Profile({ player }: { player: Row }) {
  const id = str(player, "id"),
    base = "players/" + id;
  const [stats, history, games, tournaments] = await Promise.all([
    get(base + "/statistics"),
    get(base + "/rating-history", { limit: "200" }),
    get("games", { playerId: id, limit: "200" }),
    get("tournaments", { limit: "200" }),
  ]);
  const s = record(stats),
    all = list(games),
    ts = list(tournaments),
    hist = list(history)
      .filter((h) => h.pool === "GENERAL")
      .sort(
        (a, b) =>
          Date.parse(str(a, "playedAt")) - Date.parse(str(b, "playedAt")),
      );
  const ratings = [
    Number(player.initialRating),
    ...hist.map((h) => Number(h.after)),
  ];
  const current = Number(player.rating);
  const monthly = Object.entries(record(s.monthly)).map(([name, v]) => ({
    name,
    value: Number(record(v).total),
  }));
  const winners = ts.filter((t) => t.championId === id);
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="between">
          <div>
            <h2>Perfil competitivo</h2>
            <p>{str(player, "bio", "")}</p>
          </div>
          {typeof player.photoUrl === "string" &&
            player.photoUrl.startsWith("https://") && (
              <img
                alt={str(player, "name")}
                width={72}
                height={72}
                style={{ borderRadius: 12 }}
                src={player.photoUrl}
              />
            )}
        </div>
        <small>Miembro desde {date(player.joinedAt)}</small>
      </section>
      <div className="grid">
        {Object.entries({
          "Rating interno": current,
          Posición: str(player, "position"),
          "Rating máximo": Math.max(...ratings),
          "Rating mínimo": Math.min(...ratings),
          "Variación acumulada": current - Number(player.initialRating),
        }).map(([k, v]) => (
          <div key={k} className="metric">
            <div>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          </div>
        ))}
      </div>
      <Stats data={s} />
      <div className="grid">
        <div className="panel">
          <h2>Evolución de rating</h2>
          {hist.length ? (
            <Chart
              line
              data={hist.map((r) => ({
                name: date(r.playedAt),
                value: Number(r.after),
              }))}
            />
          ) : (
            <p className="empty">Sin cambios de rating registrados.</p>
          )}
        </div>
        <div className="panel">
          <h2>Actividad mensual</h2>
          {monthly.length ? (
            <Chart data={monthly} />
          ) : (
            <p className="empty">Aún no hay partidas confirmadas.</p>
          )}
        </div>
      </div>
      <div className="panel">
        <h2>Rendimiento por color y modalidad</h2>
        <Table
          headers={[
            "Categoría",
            "Partidas",
            "Victorias",
            "Tablas",
            "Derrotas",
            "Puntuación %",
          ]}
          rows={Object.entries({
            Blancas: s.white,
            Negras: s.black,
            ...record(s.modalities),
          }).map(([k, v]) => ({
            values: [
              formats[k] ?? k,
              ...["total", "wins", "draws", "losses", "scorePercentage"].map(
                (key) => str(record(v), key),
              ),
            ],
          }))}
        />
      </div>
      <section className="panel">
        <h2>Últimos resultados</h2>
        <GameTable
          rows={all
            .filter((g) => g.status === "COMPLETED")
            .sort(
              (a, b) =>
                Date.parse(str(b, "playedAt")) - Date.parse(str(a, "playedAt")),
            )
            .slice(0, 10)}
        />
      </section>
      <section className="panel">
        <h2>Próximos enfrentamientos</h2>
        <GameTable
          rows={all.filter((g) => g.status === "SCHEDULED").slice(0, 10)}
        />
      </section>
      <div className="panel">
        <h2>Campeonatos ganados</h2>
        {winners.length ? (
          winners.map((t) => (
            <Link
              className="row"
              key={str(t, "id")}
              href={"/tournaments/" + t.slug}
            >
              {str(t, "name")}
            </Link>
          ))
        ) : (
          <p className="empty">Aún no hay títulos registrados.</p>
        )}
        <Link className="text-link" href={"/compare?a=" + id}>
          Comparar con otro jugador ↗
        </Link>
      </div>
    </div>
  );
}
