import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { FormSelect } from "@/components/ui/form-select";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar } from "@/components/portal/calendar";
import { Profile } from "@/components/portal/profile";
import {
  PlayerList,
  Competitions,
  GameTable,
  Stats,
  Standings,
  Bracket,
  MatchTable,
} from "@/components/portal/views";
import {
  get,
  list,
  record,
  str,
  date,
  formats,
} from "@/components/portal/data";
import { ServiceError } from "@/modules/persistence/access";
export const dynamic = "force-dynamic";
const labels: Record<string, string> = {
  players: "Jugadores",
  rankings: "Ranking general",
  tournaments: "Torneos",
  matches: "Enfrentamientos",
  calendar: "Calendario",
  statistics: "Estadísticas",
  compare: "Comparar jugadores",
  "hall-of-fame": "Salón de la fama",
};
const sections: Record<string, string> = {
  overview: "Resumen",
  entries: "Participantes",
  standings: "Clasificación",
  schedule: "Calendario",
  results: "Resultados",
  bracket: "Playoffs",
  statistics: "Estadísticas",
  rules: "Reglamento",
};
function Heading({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <p className="crumb">
        <Link href="/">Inicio</Link>　/　{title}
      </p>
      <h1 className="title">{title}</h1>
      {children}
    </>
  );
}
async function tournament(slug: string, tab: string) {
  const t = record(await get("tournaments/" + slug));
  const base = "tournaments/" + str(t, "id");
  const q = { tournamentId: str(t, "id"), limit: "100" };
  let content: React.ReactNode;
  if (tab === "overview")
    content = (
      <section className="panel stack">
        <span className="pill">{formats[str(t, "status")]}</span>
        <h2>{formats[str(t, "format")]}</h2>
        <p>{str(t, "description", "")}</p>
        <p>
          {date(t.startsAt)} — {date(t.endsAt)}
        </p>
      </section>
    );
  else if (tab === "entries") {
    const entries = list(await get(base + "/entries"));
    content = (
      <div className="panel">
        {entries.length
          ? entries.map((e) => (
              <p key={str(e, "id")} className="row">
                {str(e, "name", str(record(e.player), "name"))}
                <b>#{str(e, "seed")}</b>
              </p>
            ))
          : "Sin participantes inscritos."}
      </div>
    );
  } else if (tab === "standings")
    content = (
      <div className="panel">
        <Standings rows={list(await get(base + "/standings"))} />
      </div>
    );
  else if (tab === "bracket")
    content = (
      <div className="panel">
        <Bracket
          rows={list(await get(base + "/playoffs"))}
          names={Object.fromEntries(
            list(await get(base + "/entries")).map((e) => [
              str(e, "playerId"),
              str(e, "name"),
            ]),
          )}
        />
      </div>
    );
  else if (tab === "rules") {
    const r = record(t.rules);
    content = (
      <div className="panel">
        {Object.entries({
          Formato: formats[str(t, "format")],
          Vueltas: t.legs,
          "Tiempo por jugador": String(r.timeMinutes ?? 10) + " min",
          Incremento: String(r.incrementSeconds ?? 0) + " s",
          Ubicación: r.venue || "Por definir",
          Incomparecencia: r.forfeitPolicy || "Sin regla publicada",
          "Afecta al rating": t.rated ? "Sí" : "No",
          Victoria: r.winPoints ?? 1,
          Tablas: r.drawPoints ?? 0.5,
          Derrota: r.lossPoints ?? 0,
        }).map(([k, v]) => (
          <p className="row" key={k}>
            {k}
            <b>{String(v)}</b>
          </p>
        ))}
      </div>
    );
  } else if (tab === "statistics") {
    const stats = record(await get(base + "/statistics"));
    content = (
      <div className="panel stack">
        <Stats data={{ ...stats, games: stats.scheduled }} />
        <p>
          Progreso{" "}
          <Progress
            aria-label="Progreso del torneo"
            value={(Number(stats.progress) || 0) * 100}
          />
        </p>
        <p>
          Participantes: {str(stats, "participants")} · Rating promedio:{" "}
          {typeof stats.averageRating === "number"
            ? Math.round(stats.averageRating)
            : "—"}
        </p>
      </div>
    );
  } else {
    const games = list(await get("games", q));
    content = (
      <div className="panel">
        <GameTable
          rows={
            tab === "results"
              ? games.filter((g) => g.status === "COMPLETED")
              : games
          }
        />
      </div>
    );
  }

  return (
    <Heading title={str(t, "name")}>
      <nav className="tabs" aria-label="Torneo">
        {Object.entries(sections).map(([key, label]) => (
          <Link
            aria-current={tab === key ? "page" : undefined}
            key={key}
            href={
              "/tournaments/" + slug + (key === "overview" ? "" : "/" + key)
            }
          >
            {label}
          </Link>
        ))}
      </nav>
      {content}
    </Heading>
  );
}
async function player(slug: string) {
  const p = record(await get("players/" + slug));
  return (
    <Heading title={str(p, "name")}>
      <Profile player={p} />
    </Heading>
  );
}
async function content(
  key: string,
  id: string | undefined,
  tab: string,
  q: Record<string, string>,
) {
  if (key === "tournaments" && id) return tournament(id, tab);
  if (key === "players" && id) return player(id);
  if (key === "matches" && id) {
    const m = record(await get("matches/" + id));
    return (
      <Heading title={str(m, "whiteName") + " vs " + str(m, "blackName")}>
        <section className="panel">
          <h2>{str(m, "tournamentName")}</h2>
          {record(m._count).games === 0 ? (
            <p className="empty">
              Fecha por definir. Aún no hay partidas registradas.
            </p>
          ) : (
            <GameTable
              rows={list(await get("games", { matchId: id, limit: "200" }))}
            />
          )}
        </section>
      </Heading>
    );
  }
  let body: React.ReactNode;
  if (key === "matches" && q.upcoming === "1") {
    const rows = list(await get("matches", { upcoming: "1", limit: "200" }));
    return (
      <Heading title="Próximos enfrentamientos">
        <Link className="text-link" href="/matches">
          Ver todas las partidas
        </Link>
        <MatchTable rows={rows} />
      </Heading>
    );
  }
  if (key === "calendar") {
    const rows = list(await get("calendar", { limit: "100" }));
    body = (
      <div className="stack">
        <Link className="text-link" href="/matches?upcoming=1">
          Próximos enfrentamientos
        </Link>
        <Calendar
          events={rows.map((r) => ({
            id: str(r, "id"),
            match: str(r, "matchId"),
            white: str(r, "whiteName"),
            black: str(r, "blackName"),
            tournament: str(r, "tournamentName"),
            at: r.scheduledAt instanceof Date ? r.scheduledAt.toISOString() : "",
            status: formats[str(r, "status")] ?? "",
            mode: formats[str(r, "modality")] ?? "",
          }))}
        />
      </div>
    );
  } else if (key === "rankings") {
    const seasons = list(await get("seasons"));
    const rows = list(
      q.seasonId
        ? await get("season-standings", { seasonId: q.seasonId })
        : await get("rankings", {
            pool: q.pool || "GENERAL",
            limit: "200",
            q: q.q ?? "",
          }),
    );
    body = (
      <section className="panel">
        <form className="filter">
          <label>
            Temporada
            <FormSelect
              name="seasonId"
              label="Temporada"
              defaultValue={q.seasonId ?? ""}
              choices={[
                { value: "", label: "Ranking por rating" },
                ...seasons.map((season) => ({
                  value: str(season, "id"),
                  label: str(season, "name"),
                })),
              ]}
            />
          </label>
          <label>
            Modalidad
            <FormSelect
              name="pool"
              label="Modalidad"
              defaultValue={q.pool ?? "GENERAL"}
              choices={["GENERAL", "BULLET", "BLITZ", "RAPID", "CLASSICAL"].map(
                (value) => ({ value, label: formats[value] }),
              )}
            />
          </label>
          <Button className="btn">Aplicar</Button>
        </form>
        {q.seasonId ? (
          <Standings rows={rows} />
        ) : (
          <PlayerList rows={rows} rank />
        )}
      </section>
    );
  } else if (key === "statistics")
    body = <Stats data={record(await get("statistics"))} />;
  else if (key === "compare") {
    const players = list(await get("players", { limit: "100" }));
    const comparison =
      q.a && q.b && q.a !== q.b
        ? record(await get("head-to-head", { first: q.a, second: q.b }))
        : null;
    body = (
      <div className="stack">
        <form className="fields panel">
          <h2>Enfrentamientos directos</h2>
          {["a", "b"].map((k, i) => (
            <label key={k}>
              Jugador {i + 1}
              <FormSelect
                required
                name={k}
                label={"Jugador " + (i + 1)}
                defaultValue={q[k] || undefined}
                choices={players.map((p) => ({
                  value: str(p, "id"),
                  label: str(p, "name"),
                }))}
              />
            </label>
          ))}
          <Button className="btn">Comparar</Button>
        </form>
        {q.a === q.b && q.a && <p>Selecciona dos jugadores distintos.</p>}
        {comparison && (
          <>
            <Stats
              data={{ ...comparison, ...record(comparison.performance) }}
            />
            <GameTable rows={list(comparison.games)} />
          </>
        )}
      </div>
    );
  } else if (key === "hall-of-fame") {
    const [t, p] = await Promise.all([
      get("tournaments", { limit: "100" }),
      get("players", { limit: "100" }),
    ]);
    const champions = list(t).filter((v) => v.championId);
    body = (
      <div className="panel">
        {champions.length ? (
          champions.map((v) => (
            <Link
              className="row"
              key={str(v, "id")}
              href={"/tournaments/" + v.slug}
            >
              <strong>
                {str(list(p).find((x) => x.id === v.championId) ?? {}, "name")}
              </strong>
              {str(v, "name")}
            </Link>
          ))
        ) : (
          <p className="empty">
            Los campeones aparecerán aquí al concluir sus torneos.
          </p>
        )}
      </div>
    );
  } else {
    const page = Math.max(1, parseInt(q.page) || 1);
    const rows = list(
      await get(key === "matches" ? "games" : key, {
        ...q,
        page: String(page),
        limit: "25",
      }),
    );
    body = (
      <section className="panel">
        {key === "matches" && (
          <Link className="text-link" href="/matches?upcoming=1">
            Próximos enfrentamientos
          </Link>
        )}
        <form className="filter">
          <Input
            aria-label="Buscar por nombre"
            name="q"
            defaultValue={q.q}
            placeholder="Buscar por nombre"
          />
          <Button className="btn">Buscar</Button>
        </form>
        {key === "players" ? (
          <PlayerList rows={rows} />
        ) : key === "tournaments" ? (
          <Competitions rows={rows} />
        ) : (
          <GameTable rows={rows} />
        )}
        <div className="tabs">
          {[page - 1, page + 1]
            .filter((n) => n >= 1 && (n <= page || rows.length === 25))
            .map((n) => (
              <Link
                key={n}
                href={"?" + new URLSearchParams({ ...q, page: String(n) })}
              >
                {n < page ? "Anterior" : "Siguiente"}
              </Link>
            ))}
        </div>
      </section>
    );
  }
  return <Heading title={labels[key]}>{body}</Heading>;
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { path } = await params;
  const [key, id, tab = "overview"] = path;
  if (
    !Object.hasOwn(labels, key) ||
    path.length > 3 ||
    (id && !["tournaments", "matches", "players"].includes(key)) ||
    (path.length === 3 &&
      (key !== "tournaments" || !Object.hasOwn(sections, tab)))
  )
    notFound();
  const q = Object.fromEntries(
    Object.entries(await searchParams).filter(
      (e): e is [string, string] => typeof e[1] === "string",
    ),
  );
  try {
    if (process.env.DATABASE_URL) return await content(key, id, tab, q);
  } catch (e) {
    if (e instanceof ServiceError && e.status === 404) notFound();
    if (!(e instanceof ServiceError && e.status === 503)) throw e;
  }
  return (
    <Heading title={labels[key]}>
      <div className="notice">
        La consulta está temporalmente fuera de línea. Los datos estarán
        disponibles al conectar la base de datos del club.
      </div>
    </Heading>
  );
}
