import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { requireAdmin, ServiceError } from "@/modules/persistence/access";
import { get, list, record, str, date } from "@/components/portal/data";
import {
  Stats,
  Competitions,
  PlayerList,
  Standings,
  Bracket,
} from "@/components/portal/views";
import { Table } from "@/components/portal/table";
import {
  Editor,
  Wizard,
  TournamentActions,
  ResultForm,
  Settings,
  MemberEditor,
  ScheduleForm,
  AccountLink,
  TournamentEditor,
} from "@/components/admin/forms";
export const dynamic = "force-dynamic";
const pages: Record<string, string> = {
  dashboard: "Resumen",
  players: "Jugadores",
  seasons: "Temporadas",
  tournaments: "Torneos",
  matches: "Enfrentamientos",
  games: "Partidas",
  results: "Resultados",
  calendar: "Calendario",
  arbiters: "Árbitros",
  ratings: "Ratings",
  achievements: "Campeones",
  imports: "Importaciones",
  users: "Miembros",
  roles: "Roles",
  settings: "Configuración",
  audit: "Auditoría",
};
const sections: Record<string, string> = {
  overview: "Información",
  entries: "Inscripciones",
  rounds: "Rondas",
  pairings: "Emparejamientos",
  standings: "Clasificación",
  playoffs: "Playoffs",
};
const restricted = [
  "settings",
  "users",
  "roles",
  "arbiters",
  "imports",
  "audit",
];
async function view(
  key: string,
  id: string | undefined,
  section: string,
  user: string,
  q: Record<string, string>,
) {
  const read = (path: string, params: Record<string, string> = {}) =>
    get(path, { admin: "1", limit: "100", ...params }, user);
  const options = async (kind: string) =>
    list(await read(kind, { limit: "200" })).map((p) => ({
      id: str(p, "id"),
      name: str(p, "name"),
    }));
  if (key === "dashboard")
    return <Stats data={record(await read("statistics"))} />;
  if (key === "settings") {
    const c = record(await read("club"));
    return (
      <Settings
        name={str(c, "name")}
        timezone={str(c, "timezone")}
        kFactor={Number(c.kFactor)}
        initialRating={Number(c.initialRating)}
      />
    );
  }
  if (["arbiters", "users", "roles"].includes(key)) {
    const m = list(await read("users"));
    const rows =
      key === "arbiters"
        ? m.filter((r) => Array.isArray(r.roles) && r.roles.includes("ARBITER"))
        : m;
    return (
      <div className="panel stack">
        <Link className="btn" href="/admin/users/invite">
          Invitar miembro
        </Link>
        {rows.length ? (
          rows.map((r) => (
            <section key={str(r, "id")}>
              <p>Usuario {str(r, "userId")}</p>
              <MemberEditor
                userId={str(r, "userId")}
                roles={r.roles as string[]}
                locked={
                  r.userId === user ||
                  (r.roles as string[]).includes("SUPER_ADMIN")
                }
              />
            </section>
          ))
        ) : (
          <p>Sin miembros en esta lista.</p>
        )}
      </div>
    );
  }
  if (key === "players" && id) {
    const p = id === "new" ? {} : record(await read("players/" + id));
    const accounts =
      id === "new"
        ? []
        : list(await read("users"))
            .filter((member) => member.active)
            .map((member) => ({
              id: str(member, "userId"),
              name: str(member, "userId"),
            }));
    return (
      <div className="stack">
        {id !== "new" && (
          <Link href={"/admin/players/" + id + "/photo"} className="text-link">
            Gestionar fotografía ↗
          </Link>
        )}
        {id !== "new" && (
          <AccountLink
            id={id}
            userId={str(p, "userId", "")}
            accounts={accounts}
          />
        )}
        <Editor
          kind="players"
          id={id === "new" ? undefined : id}
          defaults={{
            firstName: str(p, "firstName", ""),
            lastName: str(p, "lastName", ""),
            name: str(p, "name", ""),
            bio: str(p, "bio", ""),
            active: p.active !== false,
          }}
        />
      </div>
    );
  }
  if (key === "tournaments" && id === "new") {
    const [players, seasons] = await Promise.all([
      options("players"),
      options("seasons"),
    ]);
    return <Wizard players={players} seasons={seasons} />;
  }
  if (key === "tournaments" && id) {
    const base = "tournaments/" + id;
    const t = record(await read(base));
    let body: React.ReactNode;
    if (section === "standings")
      body = <Standings rows={list(await read(base + "/standings"))} />;
    else if (section === "rounds")
      body = (
        <Table
          headers={["Ronda", "Fase"]}
          rows={list(await read(base + "/rounds")).map((r) => ({
            values: [
              str(r, "number"),
              r.stage === "PLAYOFF" ? "Playoffs" : "Liga",
            ],
          }))}
        />
      );
    else if (section === "overview")
      body = (
        <TournamentEditor
          id={id}
          published={Boolean(t.public)}
          description={str(t, "description", "")}
          status={str(t, "status")}
        />
      );
    else {
      const entries = list(await read(base + "/entries"));
      const players = await options("players");
      body = (
        <div className="stack">
          <TournamentActions
            section={section}
            id={id}
            entries={entries.map((e) => str(e, "playerId"))}
            players={players}
          />
          {section === "playoffs" && (
            <Bracket
              rows={list(await read(base + "/playoffs"))}
              names={Object.fromEntries(players.map((p) => [p.id, p.name]))}
            />
          )}
        </div>
      );
    }
    return (
      <>
        <h2>{str(t, "name")}</h2>
        <nav className="tabs" aria-label="Administrar torneo">
          {Object.entries(sections).map(([k, v]) => (
            <Link
              key={k}
              aria-current={section === k ? "page" : undefined}
              href={"/admin/" + base + (k === "overview" ? "" : "/" + k)}
            >
              {v}
            </Link>
          ))}
        </nav>
        {body}
      </>
    );
  }
  if (key === "achievements") {
    const tournaments = list(await read("tournaments")),
      players = await options("players");
    return (
      <Table
        headers={["Torneo", "Campeón"]}
        rows={tournaments
          .filter((t) => t.championId)
          .map((t) => ({
            href: "/admin/tournaments/" + t.id,
            values: [
              str(t, "name"),
              players.find((p) => p.id === t.championId)?.name ?? "—",
            ],
          }))}
      />
    );
  }
  const resource: Record<string, string> = {
    games: "games",
    results: "games",
    matches: "games",
    calendar: "games",
    ratings: "rankings",
  };
  const arbiters = key === "calendar" ? await options("arbiters") : [];
  const page = Math.max(1, parseInt(q.page) || 1);
  const rows = list(
    await read(resource[key] ?? key, {
      q: q.q ?? "",
      limit: "25",
      page: String(page),
      ...(q.status ? { status: q.status } : {}),
    }),
  );
  let body: React.ReactNode;
  if (key === "players" || key === "ratings")
    body = <PlayerList rows={rows} admin rank={key === "ratings"} />;
  else if (key === "tournaments") body = <Competitions rows={rows} admin />;
  else if (key === "audit")
    body = (
      <Table
        headers={["Operación", "Fecha", "Entidad"]}
        rows={rows.map((r) => ({
          values: [str(r, "action"), date(r.createdAt), str(r, "entityId")],
        }))}
      />
    );
  else if (key === "seasons")
    body = (
      <>
        <Table
          headers={["Temporada", "Desde", "Hasta"]}
          rows={rows.map((r) => ({
            values: [str(r, "name"), date(r.startsAt), date(r.endsAt)],
          }))}
        />
        <h2>Nueva temporada</h2>
        <Editor kind="seasons" />
      </>
    );
  else
    body = (
      <div className="stack">
        {rows.length ? (
          rows.map((g) => (
            <article className="panel stack" key={str(g, "id")}>
              <small>
                {str(g, "tournamentName")} · Partida {str(g, "number")}
              </small>
              <h3>
                {str(g, "whiteName")} · {str(g, "blackName")}
              </h3>
              {g.result != null && <p>Resultado {str(g, "result")}</p>}
              {key === "calendar" ? (
                <>
                  <p>Fecha · {date(g.scheduledAt)}</p>
                  <ScheduleForm
                    id={str(g, "id")}
                    currentArbiter={str(g, "arbiterId", "")}
                    arbiters={arbiters.filter(
                      (arbiter) => ![g.whiteId, g.blackId].includes(arbiter.id),
                    )}
                  />
                </>
              ) : (
                <ResultForm id={str(g, "id")} status={str(g, "status")} />
              )}
            </article>
          ))
        ) : (
          <p className="empty">Aún no hay partidas.</p>
        )}
      </div>
    );
  return (
    <div className="stack">
      {["players", "tournaments"].includes(key) && (
        <Link className="btn" href={"/admin/" + key + "/new"}>
          {key === "players" ? "Nuevo jugador" : "Nuevo torneo"}
        </Link>
      )}
      {["players", "tournaments", "seasons", "ratings"].includes(key) && (
        <form className="filter">
          <input
            aria-label="Buscar por nombre"
            placeholder="Buscar por nombre"
            name="q"
            defaultValue={q.q}
          />
          <button className="btn outline">Buscar</button>
        </form>
      )}
      {["results", "games", "calendar"].includes(key) && (
        <form className="filter">
          <select
            aria-label="Estado de partida"
            name="status"
            defaultValue={q.status ?? ""}
          >
            <option value="">Todos los estados</option>
            <option value="SCHEDULED">Programadas</option>
            <option value="RESULT_SUBMITTED">Por confirmar</option>
            <option value="COMPLETED">Confirmadas</option>
          </select>
          <button className="btn outline">Filtrar</button>
        </form>
      )}
      {body}
      <div className="tabs">
        {[page - 1, page + 1]
          .filter((n) => n >= 1 && (n <= page || rows.length === 25))
          .map((n) => (
            <Link
              href={"?" + new URLSearchParams({ ...q, page: String(n) })}
              key={n}
            >
              {n < page ? "Anterior" : "Siguiente"}
            </Link>
          ))}
      </div>
    </div>
  );
}
export default async function Admin({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { path = [] } = await params;
  const [key = "dashboard", id, section = "overview"] = path;
  if (
    !Object.hasOwn(pages, key) ||
    path.length > 3 ||
    (id && !["tournaments", "players"].includes(key)) ||
    (path.length === 3 &&
      (key !== "tournaments" || !Object.hasOwn(sections, section)))
  )
    notFound();
  const member = await requireAdmin(user.id).catch((e) => {
    if (e instanceof ServiceError && e.status === 403) return null;
    throw e;
  });
  if (!member)
    return (
      <p className="notice">
        Tu cuenta necesita permisos administrativos en este club.
      </p>
    );
  const isAdmin = member.roles.some((r) =>
    ["SUPER_ADMIN", "CLUB_ADMIN"].includes(r),
  );
  if (!isAdmin && restricted.includes(key))
    return (
      <p className="notice">
        Esta sección requiere permisos de administración del club.
      </p>
    );
  const q = Object.fromEntries(
    Object.entries(await searchParams).filter(
      (v): v is [string, string] => typeof v[1] === "string",
    ),
  );
  return (
    <div className="admin">
      <aside aria-label="Módulos administrativos">
        <h2 style={{ marginBottom: 16 }}>Gestión del club</h2>
        {Object.entries(pages)
          .filter(([k]) => isAdmin || !restricted.includes(k))
          .map(([k, v]) => (
            <Link
              key={k}
              aria-current={k === key ? "page" : undefined}
              href={k === "dashboard" ? "/admin" : "/admin/" + k}
            >
              {v}
            </Link>
          ))}
        <Link href="/account">Mi cuenta</Link>
      </aside>
      <div>
        <p className="crumb">
          <Link href="/admin">Administración</Link>　/　{pages[key]}
        </p>
        <h1 className="title">
          {id === "new"
            ? key === "players"
              ? "Nuevo jugador"
              : "Nuevo torneo"
            : pages[key]}
        </h1>
        {await view(key, id, section, user.id, q)}
      </div>
    </div>
  );
}
