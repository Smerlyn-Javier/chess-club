import { tournamentStatistics } from "../statistics/performance";
import { seasonStandings } from "../standings/season";
import { search } from "../search/query";
import { z } from "zod";
import { db } from "../../lib/prisma";
import { currentClub, authorize, reject } from "./access";
import { table } from "./competition";
import { id, slugify } from "./inputs";
import { playerStatistics, headToHead, type Result } from "../competition";
import type { Prisma } from "../../generated/prisma/client";
export { writeResource } from "./write";
export { requireAdmin, ServiceError } from "./access";

export async function readResource(
  path: string[],
  query = new URLSearchParams(),
  userId?: string,
) {
  if (path.length > 3) reject(404, "Ruta desconocida");
  const club = await currentClub(),
    clubId = club.id;
  const [kind, key, sub] = path;
  const admin = query.get("admin") === "1";
  if (admin)
    await authorize(db, clubId, userId ?? reject(401, "Inicia sesión"), [
      "TOURNAMENT_MANAGER",
      "ARBITER",
    ]);
  const where = { clubId },
    visible = { clubId, archivedAt: null, ...(admin ? {} : { public: true }) };
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .parse(query.get("page") ?? undefined);
  const take = z.coerce
    .number()
    .int()
    .min(1)
    .max(200)
    .default(50)
    .parse(query.get("limit") ?? undefined);
  const skip = (page - 1) * take,
    q = query.get("q")?.trim() ?? "";
  const nameFilter = q
    ? { name: { contains: q, mode: "insensitive" as const } }
    : {};
  const select = {
    ...(admin ? { userId: true } : {}),
    id: true,
    name: true,
    slug: true,
    firstName: true,
    lastName: true,
    bio: true,
    photoUrl: true,
    active: true,
    initialRating: true,
    joinedAt: true,
  };
  if (kind === "season-standings" && !key)
    return seasonStandings(clubId, id.parse(query.get("seasonId")), admin);
  if (kind === "search" && !key)
    return search(clubId, q, query.get("category"));
  if (kind === "club" && !key) return club;
  if (kind === "audit" && admin) {
    await authorize(db, clubId, userId!);
    return db.audit.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
    });
  }
  if (kind === "arbiters" && admin) {
    return db.player.findMany({
      where: { clubId, active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }
  if (kind === "users" && admin) {
    await authorize(db, clubId, userId!);
    return db.clubMember.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "asc" },
    });
  }
  if (kind === "seasons" && !key)
    return db.season.findMany({
      where: { ...where, ...nameFilter },
      orderBy: { startsAt: "desc" },
      skip,
      take,
    });
  if (kind === "players" && !key)
    return db.player.findMany({
      where: { ...where, ...nameFilter, ...(admin ? {} : { active: true }) },
      select,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take,
    });
  if (kind === "tournaments" && !key)
    return db.tournament.findMany({
      where: { ...visible, ...nameFilter },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip,
      take,
    });
  const ts = await db.tournament.findMany({ where: visible });
  const tournamentIds = ts
    .filter(
      (t) => !query.get("modality") || t.modality === query.get("modality"),
    )
    .map((t) => t.id);
  const target =
    kind === "tournaments"
      ? ts.find((t) => t.id === key || t.slug === key)
      : undefined;
  if (kind === "tournaments") {
    const t = target ?? reject(404, "Torneo desconocido");
    const filter = { clubId, tournamentId: t.id };
    if (!sub) return t;
    if (sub === "entries") {
      const es = await db.entry.findMany({
        where: filter,
        orderBy: { seed: "asc" },
      });
      const ps = await db.player.findMany({
        where: { clubId, id: { in: es.map((e) => e.playerId) } },
        select,
      });
      return es.map((e) => ({
        ...e,
        ...{ name: ps.find((p) => p.id === e.playerId)?.name },
      }));
    }
    if (sub === "standings") return table(db, t);
    if (sub === "statistics") {
      const [entries, games, ratings, players] = await Promise.all([
        db.entry.findMany({ where: filter, select: { playerId: true } }),
        db.game.findMany({
          where: { ...filter, status: { not: "CANCELLED" } },
        }),
        db.rating.findMany({
          where: { clubId, pool: t.modality },
          select: { playerId: true, rating: true },
        }),
        db.player.findMany({
          where: { clubId },
          select: { id: true, initialRating: true },
        }),
      ]);
      const current = new Map(ratings.map((r) => [r.playerId, r.rating]));
      const initial = new Map(players.map((p) => [p.id, p.initialRating]));
      return tournamentStatistics(
        entries.flatMap((e) => {
          const rating = current.get(e.playerId) ?? initial.get(e.playerId);
          return rating === undefined ? [] : [rating];
        }),
        games.length,
        games
          .filter((g) => g.status === "COMPLETED" && g.result)
          .map((g) => ({
            id: g.id,
            whiteId: g.whiteId,
            blackId: g.blackId,
            result: g.result as Result,
            playedAt: g.playedAt,
            confirmed: true,
            administrative: ["FORFEIT", "ARBITER_DECISION"].includes(
              g.reason ?? "",
            ),
            modality: t.modality,
            seasonId: t.seasonId,
            termination: g.reason ?? "OTHER",
          })),
      );
    }
    if (sub === "rounds" || sub === "pairings")
      return db.round.findMany({
        where: filter,
        orderBy: [{ stage: "asc" }, { number: "asc" }],
      });
    if (sub === "playoffs") {
      const rounds = await db.round.findMany({
        where: { ...filter, stage: { in: ["PLAYOFF", "THIRD_PLACE"] } },
        orderBy: { number: "asc" },
      });
      const ms = await db.match.findMany({
        where: { ...filter, roundId: { in: rounds.map((r) => r.id) } },
        orderBy: { board: "asc" },
      });
      return rounds.map((r) => ({
        ...r,
        matches: ms.filter((m) => m.roundId === r.id),
      }));
    }
    return reject(404, "Recurso del torneo desconocido");
  }
  const players = await db.player.findMany({
    where,
    select,
    orderBy: { name: "asc" },
  });
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const ratings = await db.rating.findMany({
    where: { ...where, pool: query.get("pool") ?? "GENERAL" },
  });
  const ratingMap = new Map(ratings.map((r) => [r.playerId, r.rating]));
  const ranking = players
    .filter((p) => admin || p.active)
    .map((p) => ({ ...p, rating: ratingMap.get(p.id) ?? p.initialRating }))
    .sort((a, b) => b.rating - a.rating);
  const ranked = ranking.map((p, i) => ({
    ...p,
    position: ranking.findIndex((r) => r.rating === ranking[i].rating) + 1,
  }));
  if (kind === "rankings")
    return ranked
      .filter((p) => slugify(p.name).includes(slugify(q)))
      .slice(skip, skip + take);
  const player = players.find((p) => p.id === key || p.slug === key);
  if (kind === "players") {
    if (!player || (!admin && !player.active))
      return reject(404, "Jugador desconocido");
    if (!sub)
      return {
        ...player,
        rating: ratingMap.get(player.id) ?? player.initialRating,
        position: ranked.find((p) => p.id === player.id)?.position ?? null,
      };
    if (sub === "rating-history") {
      const games = await db.game.findMany({
        where: { ...where, tournamentId: { in: tournamentIds } },
        select: { id: true },
      });
      return (
        await db.ratingHistory.findMany({
          where: {
            ...where,
            playerId: player.id,
            pool: query.get("pool") ?? "GENERAL",
            gameId: { in: games.map((g) => g.id) },
          },
          orderBy: [{ playedAt: "asc" }, { gameId: "asc" }],
          skip,
          take,
        })
      ).map((row) => ({ ...row, delta: row.after - row.before }));
    }
  }
  const tournament = query.get("tournamentId");
  const gf = {
    clubId,
    tournamentId: {
      in: tournament
        ? tournamentIds.filter((i) => i === tournament)
        : tournamentIds,
    },
  };
  const name = (i: string) => playerMap.get(i)?.name ?? "";
  if (kind === "matches") {
    const upcoming = !key && query.get("upcoming") === "1";
    const nextGame: Prisma.GameWhereInput = {
      status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledAt: { gte: new Date() },
    };
    const ms = await db.match.findMany({
      where: {
        ...gf,
        ...(key ? { id: id.parse(key) } : {}),
        ...(upcoming
          ? {
              winnerId: null,
              tournaments: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
              OR: [
                {
                  games: {
                    some: {
                      status: { in: ["SCHEDULED", "IN_PROGRESS", "POSTPONED"] },
                    },
                  },
                },
                {
                  tournament_rounds: { stage: { not: "LEAGUE" } },
                  games: { none: { status: { not: "CANCELLED" } } },
                },
              ],
            }
          : {}),
      },
      include: {
        tournament_rounds: { select: { stage: true, number: true } },
        _count: { select: { games: true } },
        games: {
          where: nextGame,
          orderBy: [{ scheduledAt: "asc" }, { number: "asc" }],
          select: { scheduledAt: true },
          take: 1,
        },
      },
      orderBy: upcoming
        ? [
            { tournament_rounds: { stage: "asc" } },
            { tournament_rounds: { number: "asc" } },
            { board: "asc" },
            { id: "asc" },
          ]
        : [{ createdAt: "desc" }, { board: "asc" }, { id: "asc" }],
      ...(upcoming ? {} : { skip, take }),
    });
    const enriched = ms.map(({ games, ...m }) => ({
      ...m,
      stage: m.tournament_rounds.stage,
      round: m.tournament_rounds.number,
      scheduledAt: games[0]?.scheduledAt ?? null,
      tournamentStatus: ts.find((t) => t.id === m.tournamentId)?.status,
      whiteName: name(m.playerA),
      blackName: name(m.playerB),
      tournamentName: ts.find((t) => t.id === m.tournamentId)?.name,
    }));
    if (key) return enriched[0] ?? reject(404, "Enfrentamiento desconocido");
    if (upcoming)
      return enriched
        .sort(
          (a, b) =>
            (a.scheduledAt?.getTime() ?? Number.MAX_VALUE) -
            (b.scheduledAt?.getTime() ?? Number.MAX_VALUE),
        )
        .slice(skip, skip + take);
    return enriched;
  }
  if (kind === "games" || kind === "calendar") {
    const pid = query.get("playerId");
    const status = query.get("status");
    const upcoming = query.get("upcoming") === "1";
    const matchId = query.get("matchId");
    const visibleUpcoming = ts
      .filter((t) => ["SCHEDULED", "IN_PROGRESS"].includes(t.status))
      .map((t) => t.id);
    const games = await db.game.findMany({
      where: {
        ...gf,
        ...(upcoming
          ? {
              tournamentId: {
                in: gf.tournamentId.in.filter((id) =>
                  visibleUpcoming.includes(id),
                ),
              },
              scheduledAt: { gte: new Date() },
              status: { in: ["SCHEDULED", "IN_PROGRESS"] },
            }
          : status
            ? { status }
            : {}),
        ...(matchId ? { matchId: id.parse(matchId) } : {}),
        ...(key ? { id: id.parse(key) } : {}),
        ...(pid ? { OR: [{ whiteId: id.parse(pid) }, { blackId: pid }] } : {}),
        ...(!upcoming && !admin && !status && !key
          ? { status: { not: "CANCELLED" } }
          : {}),
      },
      orderBy:
        status === "COMPLETED"
          ? [{ playedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }]
          : [{ scheduledAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      skip,
      take,
    });
    const enriched = games.map((g) => ({
      ...g,
      ...(!admin && g.status !== "COMPLETED"
        ? { result: null, pgn: null, reason: null, fen: null }
        : {}),
      modality: ts.find((t) => t.id === g.tournamentId)?.modality,
      whiteName: name(g.whiteId),
      blackName: name(g.blackId),
      ...(admin
        ? {
            arbiterName: g.arbiterId ? name(g.arbiterId) : null,
            assignedToCurrentUser: g.arbiterId
              ? playerMap.get(g.arbiterId)?.userId === userId &&
                playerMap.get(g.arbiterId)?.active === true
              : false,
            tournamentStatus: ts.find((t) => t.id === g.tournamentId)?.status,
          }
        : {}),
      tournamentName: ts.find((t) => t.id === g.tournamentId)?.name,
    }));
    return key ? (enriched[0] ?? reject(404, "Partida desconocida")) : enriched;
  }
  const games = await db.game.findMany({
    where: { ...gf, status: "COMPLETED" },
  });
  const stats = games.map((g) => ({
    ...g,
    result: g.result as Result,
    playedAt: g.playedAt,
    confirmed: true,
    administrative: ["FORFEIT", "ARBITER_DECISION"].includes(g.reason ?? ""),
    termination: g.reason!,
    modality: ts.find((t) => t.id === g.tournamentId)!.modality,
    seasonId: ts.find((t) => t.id === g.tournamentId)!.seasonId,
  }));
  if (kind === "players" && player && sub === "statistics")
    return playerStatistics(player.id, stats, club.timezone);
  if (kind === "head-to-head") {
    const a = ranked.find((p) => p.id === query.get("first")),
      b = ranked.find((p) => p.id === query.get("second"));
    if (!a || !b) return reject(422, "Seleccione dos jugadores");
    return headToHead(a, b, stats);
  }
  if (kind === "statistics")
    return {
      games: stats.length,
      players: players.length,
      tournaments: ts.length,
      whiteWins: stats.filter((g) => g.result === "1-0").length,
      blackWins: stats.filter((g) => g.result === "0-1").length,
      draws: stats.filter((g) => g.result === "1/2-1/2").length,
    };
  return reject(404, "Ruta desconocida");
}
