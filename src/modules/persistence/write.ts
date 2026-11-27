import { Prisma } from "../../generated/prisma/client";
import { z } from "zod";
import { validateAppointment } from "../scheduling/schedules";
import { validateNotation } from "../games/notation";
import { db } from "../../lib/prisma";
import { authorize, currentClub, reject } from "./access";
import {
  ids,
  id,
  playerFields,
  seasonFields,
  tournamentFields,
  slugify,
  rules,
} from "./inputs";
import { pairings, playoffs, rebuild, table } from "./competition";
import {
  validateResult,
  validateTransition,
  seriesWinner,
  type Result,
} from "../competition";

async function entries(
  tx: Prisma.TransactionClient,
  clubId: string,
  tournamentId: string,
  playerIds: string[],
) {
  if (await tx.round.count({ where: { clubId, tournamentId } }))
    reject(409, "El calendario ya está generado");
  if (
    (await tx.player.count({
      where: { clubId, id: { in: playerIds }, active: true },
    })) !== playerIds.length
  )
    reject(422, "Participante no disponible");
  await tx.entry.deleteMany({ where: { clubId, tournamentId } });
  await tx.entry.createMany({
    data: playerIds.map((playerId, i) => ({
      clubId,
      tournamentId,
      playerId,
      seed: i + 1,
    })),
  });
}
export async function writeResource(
  method: string,
  path: string[],
  input: unknown,
  userId: string,
) {
  if (path.length > 3) reject(404, "Ruta desconocida");
  return db.$transaction(
    async (tx) => {
      const club = await currentClub(tx);
      const clubId = club.id;
      // Serialize every club mutation, including ranking replay and schedule conflict checks.
      await tx.$queryRaw`SELECT 1 FROM core.clubs WHERE id = ${clubId}::uuid FOR UPDATE`;
      const [kind, key, action] = path;
      const roles =
        kind === "games"
          ? ["ARBITER", "TOURNAMENT_MANAGER"]
          : ["tournaments", "seasons"].includes(kind)
            ? ["TOURNAMENT_MANAGER"]
            : [];
      const member = await authorize(tx, clubId, userId, roles);
      let entityId = key;
      let details: Prisma.InputJsonValue = {};
      async function mutate() {
        if (kind === "players" && !action) {
          if (method === "POST" && !key) {
            const p = playerFields.parse(input),
              name = p.name ?? p.firstName + " " + p.lastName;
            return tx.player.create({
              data: {
                ...p,
                name,
                clubId,
                slug: p.slug ?? slugify(name),
                initialRating: p.initialRating ?? club.initialRating,
              },
            });
          }
          if (key && ["PATCH", "DELETE"].includes(method)) {
            const p =
              method === "DELETE"
                ? { active: false }
                : playerFields
                    .omit({ initialRating: true })
                    .partial()
                    .extend({ userId: id.nullable().optional() })
                    .parse(input);
            if ("userId" in p && p.userId) {
              const linked = await tx.clubMember.findUnique({
                where: { clubId_userId: { clubId, userId: p.userId } },
              });
              if (!linked?.active)
                reject(422, "La cuenta debe pertenecer al club.");
            }
            return tx.player.update({
              where: { clubId_id: { clubId, id: id.parse(key) } },
              data: p,
            });
          }
        }
        if (kind === "seasons" && !key && method === "POST")
          return tx.season.create({
            data: { clubId, ...seasonFields.parse(input) },
          });
        if (kind === "tournaments") {
          if (!key && method === "POST") {
            const { playerIds, ...t } = tournamentFields.parse(input);
            const result = await tx.tournament.create({
              data: { ...t, clubId, slug: t.slug ?? slugify(t.name) },
            });
            if (playerIds) await entries(tx, clubId, result.id, playerIds);
            return result;
          }
          const t =
            (await tx.tournament.findUnique({
              where: { clubId_id: { clubId, id: id.parse(key) } },
            })) ?? reject(404, "Torneo desconocido");
          if (method === "PATCH" && !action) {
            const data = z
              .object({
                status: z.string().optional(),
                public: z.boolean().optional(),
                description: z.string().max(4000).optional(),
              })
              .strict()
              .parse(input);
            if (data.status)
              validateTransition("tournament", t.status, data.status);
            if (data.status === "COMPLETED") {
              if (
                t.format !== "ROUND_ROBIN" ||
                !(await tx.game.count({
                  where: { clubId, tournamentId: key },
                })) ||
                (await tx.game.count({
                  where: {
                    clubId,
                    tournamentId: key,
                    status: { not: "COMPLETED" },
                  },
                }))
              )
                reject(409, "Competición pendiente");
              const [leader] = await table(tx, t);
              if (!leader || leader.tied)
                reject(409, "Campeonato pendiente de desempate");
              return tx.tournament.update({
                where: { id: t.id },
                data: { ...data, championId: leader.playerId },
              });
            }
            return tx.tournament.update({ where: { id: t.id }, data });
          }
          if (method === "POST" && action === "entries") {
            if (!["DRAFT", "REGISTRATION_OPEN"].includes(t.status))
              reject(409, "Inscripción cerrada");
            const { playerIds } = z.object({ playerIds: ids }).parse(input);
            await entries(tx, clubId, t.id, playerIds);
            return { count: playerIds.length };
          }
          if (method === "POST" && action === "pairings")
            return pairings(
              tx,
              club,
              t,
              z.object({ preview: z.boolean().default(false) }).parse(input)
                .preview,
            );
          if (method === "POST" && action === "playoffs")
            return (await playoffs(tx, club, t)) ?? { generated: true };
        }
        if (kind === "games" && key) {
          const g =
            (await tx.game.findUnique({
              where: { clubId_id: { clubId, id: id.parse(key) } },
            })) ?? reject(404, "Partida desconocida");
          if (
            !member.roles.some((r) =>
              ["CLUB_ADMIN", "SUPER_ADMIN", "TOURNAMENT_MANAGER"].includes(r),
            )
          ) {
            const referee = await tx.player.findUnique({
              where: { clubId_userId: { clubId, userId } },
            });
            if (!referee?.active || g.arbiterId !== referee.id)
              reject(403, "Árbitro no asignado");
          }
          const tournament = await tx.tournament.findUniqueOrThrow({
            where: { id: g.tournamentId },
          });
          if (
            tournament.status === "CANCELLED" ||
            (tournament.status === "COMPLETED" &&
              !["revisions", "confirm"].includes(action))
          )
            reject(409, "Torneo cerrado");
          if (method === "PATCH" && !action) {
            if (["COMPLETED", "RESULT_CONFIRMED"].includes(g.status))
              reject(409, "La partida ya tiene resultado");
            const data = z
              .object({
                scheduledAt: z.coerce.date().optional(),
                arbiterId: id.nullable().optional(),
                status: z
                  .enum([
                    "SCHEDULED",
                    "IN_PROGRESS",
                    "POSTPONED",
                    "CANCELLED",
                    "DISPUTED",
                  ])
                  .optional(),
              })
              .strict()
              .parse(input);
            if (data.status) validateTransition("game", g.status, data.status);
            if (data.arbiterId) {
              const arb = await tx.player.findUnique({
                where: { clubId_id: { clubId, id: data.arbiterId } },
              });
              const m =
                arb?.userId &&
                (await tx.clubMember.findUnique({
                  where: { clubId_userId: { clubId, userId: arb.userId } },
                }));
              if (
                !arb?.active ||
                !m ||
                !m.active ||
                !m.roles.includes("ARBITER") ||
                [g.whiteId, g.blackId].includes(data.arbiterId)
              )
                reject(422, "Árbitro no válido");
            }
            if (
              g.status === "RESULT_SUBMITTED" &&
              (data.status !== "DISPUTED" ||
                data.scheduledAt ||
                data.arbiterId !== undefined)
            )
              reject(409, "El resultado debe disputarse antes de editar.");
            const at = data.scheduledAt ?? g.scheduledAt,
              arbiterId =
                data.arbiterId === undefined ? g.arbiterId : data.arbiterId;
            if (at && (data.scheduledAt || data.arbiterId !== undefined)) {
              const participants = [g.whiteId, g.blackId];
              const people = arbiterId
                ? [...participants, arbiterId]
                : participants;
              const durations = new Map(
                (
                  await tx.tournament.findMany({
                    where: { clubId },
                    select: { id: true, rules: true },
                  })
                ).map((t) => [t.id, rules.parse(t.rules).timeMinutes * 120000]),
              );
              const end = new Date(
                +at + (durations.get(tournament.id) ?? 1200000),
              );
              const earliest = new Date(+at - 720 * 120000);
              const booked = await tx.game.findMany({
                where: {
                  clubId,
                  id: { not: g.id },
                  scheduledAt: { gte: earliest, lt: end },
                  status: { notIn: ["CANCELLED", "POSTPONED"] },
                  OR: [
                    { whiteId: { in: people } },
                    { blackId: { in: people } },
                    { arbiterId: { in: people } },
                  ],
                },
              });
              try {
                validateAppointment(
                  { id: g.id, start: at, end, participants, arbiterId },
                  booked.map((other) => ({
                    id: other.id,
                    start: other.scheduledAt!,
                    end: new Date(
                      +other.scheduledAt! +
                        (durations.get(other.tournamentId) ?? 1200000),
                    ),
                    participants: [other.whiteId, other.blackId],
                    arbiterId: other.arbiterId,
                  })),
                );
              } catch {
                reject(
                  409,
                  "El horario se solapa con otra partida del jugador o árbitro.",
                );
              }
              details = {
                previous: g.scheduledAt?.toISOString() ?? null,
                scheduledAt: at.toISOString(),
                arbiterId,
              };
            }
            return tx.game.update({ where: { id: g.id }, data });
          }
          if (
            method === "POST" &&
            (action === "results" || action === "revisions")
          ) {
            const p = z
              .object({
                result: z.enum(["1-0", "0-1", "1/2-1/2"]),
                reason: z.string(),
                playedAt: z.coerce.date(),
                pgn: z.string().max(100000).optional(),
                fen: z.string().max(120).optional(),
                revisionReason: z.string().min(5).max(500).optional(),
              })
              .strict()
              .parse(input);
            validateResult(p.result, p.reason);
            validateNotation(p.pgn, p.fen, p.result);
            const { revisionReason, ...data } = p;
            if (action === "revisions") {
              if (
                !member.roles.some((r) =>
                  ["SUPER_ADMIN", "CLUB_ADMIN"].includes(r),
                )
              )
                reject(403, "Revisión reservada al administrador");
              if (g.status !== "COMPLETED" || !revisionReason)
                reject(409, "Revisión no válida");
              if (
                await tx.round.count({
                  where: {
                    clubId,
                    tournamentId: g.tournamentId,
                    stage: "PLAYOFF",
                  },
                })
              )
                reject(
                  409,
                  "Revise el cuadro eliminatorio antes de corregir un resultado",
                );
              await tx.revision.create({
                data: {
                  clubId,
                  userId,
                  gameId: g.id,
                  reason: revisionReason,
                  previous: JSON.parse(JSON.stringify(g)),
                },
              });
              const updated = await tx.game.update({
                where: { id: g.id },
                data,
              });
              await rebuild(tx, club);
              await tx.tournament.updateMany({
                where: { clubId, id: g.tournamentId, status: "COMPLETED" },
                data: { status: "IN_PROGRESS", championId: null },
              });
              return updated;
            }
            if (tournament.status === "SCHEDULED") {
              validateTransition(
                "tournament",
                tournament.status,
                "IN_PROGRESS",
              );
              await tx.tournament.update({
                where: { id: tournament.id },
                data: { status: "IN_PROGRESS" },
              });
            } else if (tournament.status !== "IN_PROGRESS")
              reject(409, "Torneo pendiente de inicio");
            if (g.status === "SCHEDULED")
              validateTransition("game", g.status, "IN_PROGRESS");
            validateTransition(
              "game",
              g.status === "SCHEDULED" ? "IN_PROGRESS" : g.status,
              "RESULT_SUBMITTED",
            );
            return tx.game.update({
              where: { id: g.id },
              data: { ...data, status: "RESULT_SUBMITTED" },
            });
          }
          if (method === "POST" && action === "tiebreak") {
            if (
              !member.roles.some((r) =>
                ["CLUB_ADMIN", "SUPER_ADMIN", "TOURNAMENT_MANAGER"].includes(r),
              )
            )
              reject(403, "Acceso denegado");
            const match = await tx.match.findUniqueOrThrow({
              where: { id: g.matchId },
            });
            const round = await tx.round.findUniqueOrThrow({
              where: { id: match.roundId },
            });
            if (round.stage === "LEAGUE" || match.winnerId)
              reject(409, "Serie no disponible");
            const games = await tx.game.findMany({
              where: { clubId, matchId: match.id },
              orderBy: { number: "asc" },
            });
            if (
              games.some((x) => x.status !== "COMPLETED") ||
              seriesWinner(
                [match.playerA, match.playerB],
                games.map((x) => ({
                  ...x,
                  result: x.result as Result,
                  confirmed: true,
                })),
                games.length,
              )
            )
              reject(409, "Se requiere una serie empatada y confirmada");
            const last = games[games.length - 1];
            return tx.game.create({
              data: {
                clubId,
                matchId: match.id,
                tournamentId: g.tournamentId,
                whiteId: last.blackId,
                blackId: last.whiteId,
                number: last.number + 1,
                kFactor: club.kFactor,
                rated: g.rated,
              },
            });
          }
          if (method === "POST" && action === "confirm") {
            if (g.status === "COMPLETED") return g;
            validateTransition("game", g.status, "RESULT_CONFIRMED");
            const result = await tx.game.update({
              where: { id: g.id },
              data: { status: "COMPLETED" },
            });
            await rebuild(tx, club);
            return result;
          }
        }
        return reject(404, "Operación desconocida");
      }
      const result = await mutate();
      if (!entityId && result && typeof result === "object" && "id" in result)
        entityId = String(result.id);
      await tx.audit.create({
        data: {
          clubId,
          userId,
          entityId: entityId ?? clubId,
          action: [method, ...path].join("/"),
          details,
        },
      });
      return result;
    },
    { timeout: 60000, maxWait: 10000 },
  );
}
