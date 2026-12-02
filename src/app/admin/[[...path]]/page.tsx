import { Button } from "@/components/ui/button";
import type { User } from "@supabase/supabase-js";
import { MembersTable } from "@/components/admin/members-table";
import { Input } from "@/components/ui/input";
import { GamesTable, type GamesTableVariant } from "@/components/admin/games-table";
import type { AdminGame } from "@/components/admin/game-dialogs";
import { stageLabel } from "@/components/admin/status-badge";
import {
  MatchActions,
  MatchesTable,
  type AdminMatch,
} from "@/components/admin/matches-table";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  Award,
  CalendarDays,
  ChartLine,
  ClipboardList,
  Crown,
  History,
  LayoutDashboard,
  ListChecks,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { ServiceError } from "@/modules/persistence/access";
import { adminMembership } from "@/lib/permissions/admin";
import {
  get,
  list,
  record,
  str,
  date,
  type Row,
} from "@/components/portal/data";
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
  Settings,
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
  ratings: "Ratings",
  achievements: "Campeones",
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
const restricted = ["settings", "users", "roles", "audit"];
const navigation: { group: string; items: [string, LucideIcon][] }[] = [
  { group: "General", items: [["dashboard", LayoutDashboard]] },
  {
    group: "Competición",
    items: [
      ["tournaments", Trophy],
      ["seasons", CalendarDays],
      ["matches", Swords],
      ["games", ClipboardList],
      ["results", ListChecks],
      ["calendar", CalendarDays],
    ],
  },
  {
    group: "Jugadores",
    items: [
      ["players", UserRound],
      ["ratings", ChartLine],
      ["achievements", Award],
    ],
  },
  {
    group: "Club",
    items: [
      ["users", Users],
      ["roles", ShieldCheck],
      ["settings", SettingsIcon],
      ["audit", History],
    ],
  },
];
const statusTabs: [string, string][] = [
  ["", "Todas"],
  ["SCHEDULED", "Programadas"],
  ["RESULT_SUBMITTED", "Por confirmar"],
  ["COMPLETED", "Confirmadas"],
  ["CANCELLED", "Canceladas"],
];
const iso = (value: unknown) =>
  value instanceof Date
    ? value.toISOString()
    : typeof value === "string" && value
      ? value
      : undefined;
const opt = (row: Row, key: string) => str(row, key, "") || undefined;
function toMatch(m: Row): AdminMatch {
  return {
    id: str(m, "id"),
    tournamentId: str(m, "tournamentId"),
    tournamentName: str(m, "tournamentName"),
    playerAName: str(m, "whiteName"),
    playerBName: str(m, "blackName"),
    stage: str(m, "stage"),
    round: Number(m.round),
    scheduledAt: iso(m.scheduledAt),
    games: Number(record(m._count).games ?? 0),
    winnerName: m.winnerId
      ? str(m, m.winnerId === m.playerA ? "whiteName" : "blackName")
      : undefined,
  };
}
function Pagination({
  page,
  hasNext,
  q,
}: {
  page: number;
  hasNext: boolean;
  q: Record<string, string>;
}) {
  if (page === 1 && !hasNext) return null;
  const href = (n: number) => "?" + new URLSearchParams({ ...q, page: String(n) });
  return (
    <nav aria-label="Paginación" className="flex items-center justify-end gap-2">
      <span className="mr-1 text-sm text-muted-foreground">Página {page}</span>
      {page > 1 && (
        <Button asChild size="sm" variant="outline">
          <Link href={href(page - 1)}>Anterior</Link>
        </Button>
      )}
      {hasNext && (
        <Button asChild size="sm" variant="outline">
          <Link href={href(page + 1)}>Siguiente</Link>
        </Button>
      )}
    </nav>
  );
}
function SearchForm({ value, label }: { value?: string; label: string }) {
  return (
    <form className="filter" role="search">
      <Input aria-label={label} placeholder={label} name="q" defaultValue={value} />
      <Button variant="outline" type="submit">
        <Search aria-hidden="true" />
        Buscar
      </Button>
    </form>
  );
}
async function view(
  key: string,
  id: string | undefined,
  section: string,
  actor: User,
  q: Record<string, string>,
  canManage: boolean,
  isAdmin: boolean,
) {
  const user = actor.id;
  const read = (path: string, params: Record<string, string> = {}) =>
    get(path, { admin: "1", limit: "100", ...params }, user);
  const options = async (kind: string) =>
    list(await read(kind, { limit: "200" })).map((p) => ({
      id: str(p, "id"),
      name: str(p, "name"),
    }));
  if (key === "dashboard") {
    const [stats, upcoming] = await Promise.all([
      read("statistics"),
      read("matches", { upcoming: "1", limit: "4" }),
    ]);
    return (
      <div className="stack">
        <Stats data={record(stats)} />
        <section className="grid gap-4">
          <div className="between">
            <h2>Próximos enfrentamientos</h2>
            <Link className="text-link" href="/admin/matches?upcoming=1">
              Ver todos
            </Link>
          </div>
          <MatchesTable
            rows={list(upcoming).map(toMatch)}
            caption="Próximos enfrentamientos"
            empty="No hay enfrentamientos pendientes."
          />
        </section>
      </div>
    );
  }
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
  if (key === "users" || key === "roles")
    return <MembersTable actor={actor} page={q.page} />;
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
    else if (section === "overview") {
      const [seasons, rounds] = canManage
        ? await Promise.all([options("seasons"), read(base + "/rounds")])
        : [[], []];
      body = canManage ? (
        <TournamentEditor
          key={t.updatedAt instanceof Date ? t.updatedAt.toISOString() : id}
          id={id}
          name={str(t, "name")}
          published={Boolean(t.public)}
          description={str(t, "description", "")}
          status={str(t, "status")}
          seasonId={str(t, "seasonId", "")}
          seasons={seasons}
          startsAt={t.startsAt instanceof Date ? t.startsAt.toISOString() : ""}
          endsAt={t.endsAt instanceof Date ? t.endsAt.toISOString() : ""}
          format={str(t, "format")}
          modality={str(t, "modality")}
          legs={Number(t.legs)}
          rated={Boolean(t.rated)}
          canEditCompetition={list(rounds).length === 0}
          canArchive={isAdmin}
        />
      ) : (
        <p className="panel">{str(t, "description", "")}</p>
      );
    } else {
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
              admin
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
  const toGame = (g: Row): AdminGame => ({
    id: str(g, "id"),
    matchId: str(g, "matchId"),
    number: Number(g.number),
    tournamentName: str(g, "tournamentName"),
    whiteId: str(g, "whiteId"),
    blackId: str(g, "blackId"),
    whiteName: str(g, "whiteName"),
    blackName: str(g, "blackName"),
    status: str(g, "status"),
    result: opt(g, "result"),
    reason: opt(g, "reason"),
    scheduledAt: iso(g.scheduledAt),
    playedAt: iso(g.playedAt),
    pgn: opt(g, "pgn"),
    fen: opt(g, "fen"),
    arbiterId: opt(g, "arbiterId"),
    arbiterName: opt(g, "arbiterName"),
    canEditResult:
      (canManage || g.assignedToCurrentUser === true) &&
      g.tournamentStatus !== "CANCELLED",
    canSchedule:
      canManage &&
      ["SCHEDULED", "IN_PROGRESS"].includes(str(g, "tournamentStatus")) &&
      ["SCHEDULED", "IN_PROGRESS", "POSTPONED", "DISPUTED"].includes(
        str(g, "status"),
      ),
  });
  if (key === "matches" && id) {
    const [matchData, gameData, arbiters] = await Promise.all([
      read("matches/" + id),
      read("games", { matchId: id, limit: "200" }),
      canManage ? options("arbiters") : [],
    ]);
    const match = record(matchData);
    const games = list(gameData).sort(
      (a, b) => Number(a.number) - Number(b.number),
    );
    const players = [
      { id: str(match, "playerA"), name: str(match, "whiteName") },
      { id: str(match, "playerB"), name: str(match, "blackName") },
    ];
    const winner = players.find((p) => p.id === match.winnerId);
    const canAdd =
      canManage &&
      !match.winnerId &&
      match.stage !== "LEAGUE" &&
      ["SCHEDULED", "IN_PROGRESS"].includes(str(match, "tournamentStatus")) &&
      games.every((game) =>
        ["COMPLETED", "CANCELLED"].includes(str(game, "status")),
      );
    return (
      <div className="stack">
        <section className="panel grid gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="grid gap-1">
              <small>
                <Link href={"/admin/tournaments/" + str(match, "tournamentId")}>
                  {str(match, "tournamentName")}
                </Link>{" "}
                · {stageLabel(str(match, "stage"), Number(match.round))}
              </small>
              <h2>
                {players[0].name}
                <span className="px-2 font-normal text-muted-foreground">vs.</span>
                {players[1].name}
              </h2>
            </div>
            {winner ? (
              <Badge className="gap-1">
                <Crown aria-hidden="true" />
                Ganador · {winner.name}
              </Badge>
            ) : (
              <Badge variant="outline">Sin decidir</Badge>
            )}
          </div>
          {(canAdd || match.stage !== "LEAGUE") && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              {canAdd ? <MatchActions id={id} players={players} /> : <span />}
              {match.stage !== "LEAGUE" && (
                <Link
                  className="text-link"
                  href={"/admin/tournaments/" + match.tournamentId + "/playoffs"}
                >
                  Gestionar eliminatorias ↗
                </Link>
              )}
            </div>
          )}
        </section>
        <section className="grid gap-3">
          <h2>Partidas</h2>
          <GamesTable
            variant="match"
            rows={games.map(toGame)}
            canManage={canManage}
            isAdmin={isAdmin}
            arbiters={arbiters}
            caption="Partidas del enfrentamiento"
            empty="Aún no hay partidas registradas para este enfrentamiento."
          />
        </section>
      </div>
    );
  }
  const resource: Record<string, string> = {
    games: "games",
    results: "games",
    matches: "matches",
    calendar: "calendar",
    ratings: "rankings",
  };
  const page = Math.max(1, parseInt(q.page) || 1);
  const upcoming =
    ["matches", "calendar"].includes(key) && q.upcoming === "1";
  const [data, arbiters] = await Promise.all([
    read(resource[key] ?? key, {
      q: q.q ?? "",
      limit: "25",
      page: String(page),
      ...(q.status && !upcoming ? { status: q.status } : {}),
      ...(upcoming ? { upcoming: "1" } : {}),
    }),
    ["games", "results", "calendar"].includes(key) && canManage
      ? options("arbiters")
      : [],
  ]);
  const rows = list(data);
  const pagination = (
    <Pagination page={page} hasNext={rows.length === 25} q={q} />
  );
  if (["games", "results", "calendar"].includes(key)) {
    const tabs: [string, string, boolean][] = [
      ...(key === "calendar"
        ? ([["/admin/calendar?upcoming=1", "Próximas con fecha", upcoming]] as [
            string,
            string,
            boolean,
          ][])
        : []),
      ...statusTabs.map(
        ([value, label]): [string, string, boolean] => [
          "/admin/" + key + (value ? "?status=" + value : ""),
          label,
          !upcoming && (q.status ?? "") === value,
        ],
      ),
    ];
    return (
      <div className="grid gap-4">
        <div className="admin-toolbar">
          <nav className="tabs" aria-label="Filtrar por estado">
            {tabs.map(([href, label, current]) => (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
          {key === "calendar" && (
            <Link className="text-link" href="/admin/matches?upcoming=1">
              Próximos enfrentamientos →
            </Link>
          )}
        </div>
        <GamesTable
          variant={key as GamesTableVariant}
          rows={rows.map(toGame)}
          canManage={canManage}
          isAdmin={isAdmin}
          arbiters={arbiters}
          caption={pages[key]}
          empty={
            upcoming
              ? "No hay partidas próximas con fecha asignada."
              : "Aún no hay partidas para esta selección."
          }
        />
        {pagination}
      </div>
    );
  }
  if (key === "matches")
    return (
      <div className="grid gap-4">
        <nav className="tabs" aria-label="Filtrar enfrentamientos">
          <Link href="/admin/matches" aria-current={!upcoming ? "page" : undefined}>
            Todos
          </Link>
          <Link
            href="/admin/matches?upcoming=1"
            aria-current={upcoming ? "page" : undefined}
          >
            Próximos
          </Link>
        </nav>
        <MatchesTable
          rows={rows.map(toMatch)}
          caption="Enfrentamientos"
          empty={
            upcoming
              ? "No hay enfrentamientos pendientes."
              : "Aún no hay enfrentamientos."
          }
        />
        {pagination}
      </div>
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
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <Table
          headers={["Temporada", "Desde", "Hasta"]}
          rows={rows.map((r) => ({
            values: [str(r, "name"), date(r.startsAt), date(r.endsAt)],
          }))}
        />
        <section className="grid gap-3">
          <h2>Nueva temporada</h2>
          <Editor kind="seasons" />
        </section>
      </div>
    );
  return (
    <div className="grid gap-4">
      {["players", "tournaments", "seasons", "ratings"].includes(key) && (
        <SearchForm value={q.q} label="Buscar por nombre" />
      )}
      {body}
      {pagination}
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
  if (key === "arbiters" && path.length === 1) redirect("/admin/calendar");
  if (
    !Object.hasOwn(pages, key) ||
    path.length > 3 ||
    (id && !["tournaments", "players", "matches"].includes(key)) ||
    (path.length === 3 &&
      (key !== "tournaments" || !Object.hasOwn(sections, section)))
  )
    notFound();
  const member = await adminMembership(user.id);
  if (!member)
    return (
      <p className="notice">
        Tu cuenta necesita permisos administrativos en este club.
      </p>
    );
  const isAdmin = member.roles.some((r) =>
    ["SUPER_ADMIN", "CLUB_ADMIN"].includes(r),
  );
  const canManage = isAdmin || member.roles.includes("TOURNAMENT_MANAGER");
  const managingMembers = key === "users" || key === "roles";
  if (!isAdmin && (restricted.includes(key) || (key === "players" && id)))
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
  const heading =
    id === "new"
      ? key === "players"
        ? "Nuevo jugador"
        : "Nuevo torneo"
      : pages[key];
  const headerAction =
    key === "tournaments" && !id && canManage ? (
      <Button asChild>
        <Link href="/admin/tournaments/new">Nuevo torneo</Link>
      </Button>
    ) : key === "players" && !id && isAdmin ? (
      <Button asChild>
        <Link href="/admin/players/new">Nuevo jugador</Link>
      </Button>
    ) : managingMembers ? (
      <Button asChild>
        <Link href="/admin/users/invite">Invitar miembro</Link>
      </Button>
    ) : null;
  return (
    <div className="admin">
      <aside aria-label="Módulos administrativos">
        <h2>Gestión del club</h2>
        {navigation.map(({ group, items }) => {
          const visible = items.filter(([k]) => isAdmin || !restricted.includes(k));
          if (!visible.length) return null;
          return (
            <div key={group} className="contents">
              <span className="nav-group">{group}</span>
              {visible.map(([k, Icon]) => (
                <Link
                  key={k}
                  aria-current={k === key ? "page" : undefined}
                  href={k === "dashboard" ? "/admin" : "/admin/" + k}
                >
                  <Icon aria-hidden="true" />
                  {pages[k]}
                </Link>
              ))}
            </div>
          );
        })}
      </aside>
      <div className="min-w-0">
        <nav aria-label="Ruta de navegación" className="crumb">
          <Link href="/admin">Administración</Link>
          {key !== "dashboard" && (
            <>
              <span className="px-2" aria-hidden="true">/</span>
              {id ? <Link href={"/admin/" + key}>{pages[key]}</Link> : pages[key]}
            </>
          )}
        </nav>
        <div className="between admin-list-heading">
          <h1 className="title">{heading}</h1>
          {headerAction}
        </div>
        {await view(
          key,
          id,
          section,
          user,
          q,
          canManage,
          isAdmin,
        ).catch((error: unknown) => {
          if (error instanceof ServiceError && error.status === 404) notFound();
          throw error;
        })}
      </div>
    </div>
  );
}
