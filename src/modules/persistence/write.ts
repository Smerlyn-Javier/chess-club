import { Prisma } from "../../generated/prisma/client";
import { z } from "zod";
import { assertScheduleAvailable } from "./scheduling";
import { resultFields, verifyGameResult } from "./result-form";
import { db } from "../../lib/prisma";
import { authorize, currentClub, reject } from "./access";
import {
  ids,
  id,
  playerFields,
  seasonFields,
  tournamentFields,
  tournamentUpdate,
  slugify,
  rules,
} from "./inputs";
import { pairings, playoffs, rebuild, table } from "./competition";
import { validateTransition, seriesWinner, type Result } from "../competition";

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
          : ["tournaments", "seasons", "matches"].includes(kind)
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
          if (method === "DELETE" && !action) {
            await authorize(tx, clubId, userId);
            if (t.archivedAt) return t;
            return tx.tournament.update({
              where: { id: t.id },
              data: { archivedAt: new Date(), public: false },
            });
          }
          if (t.archivedAt) reject(404, "Torneo desconocido");
          if (method === "PATCH" && !action) {
            const data = tournamentUpdate.parse(input);
            const startsAt = data.startsAt === undefined ? t.startsAt : data.startsAt;
            const endsAt = data.endsAt === undefined ? t.endsAt : data.endsAt;
            if (startsAt && endsAt && startsAt > endsAt)
              reject(422, "La fecha de cierre debe ser posterior o igual a la fecha de inicio.");
            if (
              data.seasonId &&
              !(await tx.season.findUnique({
                where: { clubId_id: { clubId, id: data.seasonId } },
                select: { id: true },
              }))
            )
              reject(422, "La temporada no pertenece al club.");
            if (
              (["format", "modality", "legs", "rated"] as const).some(
                (field) => data[field] !== undefined && data[field] !== t[field],
              ) &&
              (await tx.round.count({ where: { clubId, tournamentId: t.id } }))
            )
              reject(409, "La configuración de juego queda fijada al generar las rondas.");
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
                    status: { notIn: ["COMPLETED", "CANCELLED"] },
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
        if (
          kind === "matches" &&
          key &&
          action === "games" &&
          method === "POST"
        ) {
          const match =
            (await tx.match.findUnique({
              where: { clubId_id: { clubId, id: id.parse(key) } },
              include: { tournaments: true, tournament_rounds: true },
            })) ?? reject(404, "Enfrentamiento desconocido");
          if (match.tournaments.archivedAt)
            reject(404, "Enfrentamiento desconocido");
          if (
            !["SCHEDULED", "IN_PROGRESS"].includes(match.tournaments.status) ||
            match.winnerId
          )
            reject(409, "El enfrentamiento está cerrado");
          if (match.tournament_rounds.stage === "LEAGUE")
            reject(409, "Edita la partida existente de este enfrentamiento");
          if (
            await tx.game.count({
              where: {
                clubId,
                matchId: match.id,
                status: { notIn: ["COMPLETED", "CANCELLED"] },
              },
            })
          )
            reject(
              409,
              "Registra el resultado de la partida pendiente antes de añadir otra",
            );
          const data = z
            .union([
              z.object({ whiteId: id, scheduledAt: z.coerce.date() }).strict(),
              resultFields.extend({ whiteId: id }).strict(),
            ])
            .parse(input);
          const { whiteId } = data;
          if (whiteId !== match.playerA && whiteId !== match.playerB)
            reject(422, "Las blancas deben pertenecer al enfrentamiento");
          const blackId =
            whiteId === match.playerA ? match.playerB : match.playerA;
          const completed = "result" in data;
          if (completed) {
            if (!data.playedAt) reject(422, "Indica la fecha de juego");
            verifyGameResult(data);
          } else
            await assertScheduleAvailable(
              tx,
              { clubId, tournamentId: match.tournamentId, whiteId, blackId },
              data.scheduledAt,
            );
          const last = await tx.game.findFirst({
            where: { clubId, matchId: match.id },
            orderBy: { number: "desc" },
            select: { number: true },
          });
          if (completed && match.tournaments.status === "SCHEDULED")
            await tx.tournament.update({
              where: { id: match.tournamentId },
              data: { status: "IN_PROGRESS" },
            });
          const game = await tx.game.create({
            data: {
              ...data,
              clubId,
              tournamentId: match.tournamentId,
              matchId: match.id,
              number: (last?.number ?? 0) + 1,
              whiteId,
              blackId,
              status: completed ? "COMPLETED" : "SCHEDULED",
              rated: match.tournaments.rated,
              kFactor: club.kFactor,
            },
          });
          if (completed) await rebuild(tx, club);
          return game;
        }
        if (kind === "games" && key) {
          const g =
            (await tx.game.findUnique({
              where: { clubId_id: { clubId, id: id.parse(key) } },
            })) ?? reject(404, "Partida desconocida");
          const isAdmin = member.roles.some((role) =>
            ["SUPER_ADMIN", "CLUB_ADMIN"].includes(role),
          );
          const canManage =
            isAdmin || member.roles.includes("TOURNAMENT_MANAGER");
          if (!canManage) {
            const referee = await tx.player.findUnique({
              where: { clubId_userId: { clubId, userId } },
            });
            if (!referee?.active || g.arbiterId !== referee.id)
              reject(403, "Árbitro no asignado");
          }
          const tournament = await tx.tournament.findUniqueOrThrow({
            where: { id: g.tournamentId },
          });
          if (tournament.archivedAt) reject(404, "Partida desconocida");
          if (
            tournament.status === "CANCELLED" ||
            (tournament.status === "COMPLETED" &&
              !(
                method === "DELETE" ||
                ["revisions", "confirm", "results"].includes(action)
              ))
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
            const status =
              data.status ??
              (g.status === "POSTPONED" && data.scheduledAt
                ? "SCHEDULED"
                : undefined);
            if (status) validateTransition("game", g.status, status);
            if (data.arbiterId) {
              const arb = await tx.player.findUnique({
                where: { clubId_id: { clubId, id: data.arbiterId } },
              });
              if (
                !arb?.active ||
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
              await assertScheduleAvailable(tx, { ...g, arbiterId }, at);
              details = {
                previous: g.scheduledAt?.toISOString() ?? null,
                scheduledAt: at.toISOString(),
                arbiterId,
              };
            }
            return tx.game.update({
              where: { id: g.id },
              data: { ...data, status },
            });
          }
          if (
            (method === "POST" && ["results", "revisions"].includes(action)) ||
            (method === "DELETE" && (!action || action === "results"))
          ) {
            const removing = method === "DELETE";
            const removingResult = removing && action === "results";
            const confirmed = g.status === "COMPLETED";
            const revising = action === "revisions";
            if ((removing || revising) && !canManage)
              reject(403, "Se requiere gestión del torneo");
            if (confirmed && removing && !isAdmin)
              reject(
                403,
                "Retirar un resultado confirmado requiere un administrador del club",
              );
            if (revising && !confirmed)
              reject(409, "La partida no tiene un resultado confirmado");
            if (confirmed && !removing && !revising)
              reject(409, "Utiliza la edición de resultados confirmados");
            if (removingResult && !g.result)
              reject(409, "La partida no tiene un resultado");
            if (g.status === "CANCELLED") return g;
            const note = z.string().trim().min(5).max(500);
            const revisionReason = removing
              ? z.object({ revisionReason: note }).strict().parse(input)
                  .revisionReason
              : undefined;
            const submitted = removing
              ? undefined
              : resultFields
                  .extend({
                    revisionReason: note.optional(),
                    confirm: z.boolean().optional(),
                  })
                  .strict()
                  .parse(input);
            if (submitted) {
              verifyGameResult(submitted);
              if (!submitted.playedAt && (!confirmed || g.playedAt || g.rated))
                reject(422, "Indica la fecha de juego");
              if (revising && !submitted.revisionReason)
                reject(422, "Indica el motivo de la edición");
            }

            const outcomeChanged =
              confirmed && (removing || submitted?.result !== g.result);
            const round = await tx.match.findUniqueOrThrow({
              where: { id: g.matchId },
              select: {
                tournament_rounds: true,
                winnerId: true,
                playerA: true,
                playerB: true,
              },
            });
            const stage = round.tournament_rounds.stage;
            const successor =
              outcomeChanged && stage !== "THIRD_PLACE"
                ? await tx.round.findFirst({
                    where: {
                      clubId,
                      tournamentId: tournament.id,
                      stage: "PLAYOFF",
                      ...(stage === "LEAGUE"
                        ? {}
                        : { number: { gt: round.tournament_rounds.number } }),
                    },
                    select: { id: true },
                  })
                : null;
            const qualified = async () =>
              JSON.stringify(
                (await table(tx, tournament))
                  .slice(0, rules.parse(tournament.rules).qualifiers)
                  .map((row) => [row.playerId, row.position, row.tied]),
              );
            const previousQualifiers =
              successor && stage === "LEAGUE" ? await qualified() : null;
            if (removing || revising || g.result) {
              await tx.revision.create({
                data: {
                  clubId,
                  userId,
                  gameId: g.id,
                  reason:
                    revisionReason ??
                    submitted?.revisionReason ??
                    "Actualización antes de confirmar",
                  previous: JSON.parse(JSON.stringify(g)),
                },
              });
            }
            if (!removing && !revising && tournament.status === "SCHEDULED") {
              validateTransition(
                "tournament",
                tournament.status,
                "IN_PROGRESS",
              );
              await tx.tournament.update({
                where: { id: tournament.id },
                data: { status: "IN_PROGRESS" },
              });
            } else if (
              !removing &&
              !revising &&
              tournament.status !== "IN_PROGRESS"
            ) {
              reject(409, "Torneo pendiente de inicio");
            }
            if (submitted && !revising && g.status !== "RESULT_SUBMITTED") {
              if (g.status === "SCHEDULED")
                validateTransition("game", g.status, "IN_PROGRESS");
              validateTransition(
                "game",
                g.status === "SCHEDULED" ? "IN_PROGRESS" : g.status,
                "RESULT_SUBMITTED",
              );
            }
            if (submitted?.confirm && !canManage)
              reject(403, "La confirmación requiere gestión del torneo");
            const update = submitted
              ? {
                  result: submitted.result,
                  reason: submitted.reason,
                  playedAt: submitted.playedAt,
                  pgn: submitted.pgn,
                  fen: submitted.fen,
                  status:
                    revising || submitted.confirm
                      ? "COMPLETED"
                      : "RESULT_SUBMITTED",
                }
              : {
                  result: null,
                  reason: null,
                  playedAt: null,
                  pgn: null,
                  fen: null,
                  status: removingResult ? "SCHEDULED" : "CANCELLED",
                };
            const updated = await tx.game.update({
              where: { id: g.id },
              data: update,
            });
            if (confirmed || updated.status === "COMPLETED")
              await rebuild(tx, club);
            if (
              previousQualifiers !== null &&
              previousQualifiers !== (await qualified())
            )
              reject(
                409,
                "La corrección cambia la clasificación que originó el cuadro. Revisa las eliminatorias antes de modificar el marcador.",
              );
            if (successor && stage !== "LEAGUE") {
              const series = await tx.game.findMany({
                where: {
                  clubId,
                  matchId: g.matchId,
                  status: { not: "CANCELLED" },
                },
              });
              const winner = seriesWinner(
                [round.playerA, round.playerB],
                series.map((game) => ({
                  ...game,
                  result: game.result as Result,
                  confirmed: game.status === "COMPLETED",
                })),
                rules.parse(tournament.rules).seriesGames,
              );
              if (!winner || winner !== round.winnerId)
                reject(
                  409,
                  "La corrección cambiaría al ganador de una serie ya utilizada en el cuadro.",
                );
            }
            if (outcomeChanged && !successor) {
              await tx.match.update({
                where: { id: g.matchId },
                data: { winnerId: null },
              });
              if (tournament.status === "COMPLETED")
                await tx.tournament.update({
                  where: { id: tournament.id },
                  data: { status: "IN_PROGRESS", championId: null },
                });
            }
            if (updated.status === "COMPLETED" && stage === "LEAGUE") {
              const winnerId =
                updated.result === "1-0"
                  ? updated.whiteId
                  : updated.result === "0-1"
                    ? updated.blackId
                    : null;
              await tx.match.update({
                where: { id: g.matchId },
                data: { winnerId },
              });
            } else if (removing && stage === "LEAGUE") {
              await tx.match.update({
                where: { id: g.matchId },
                data: { winnerId: null },
              });
            }
            return updated;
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
            const match = await tx.match.findUniqueOrThrow({
              where: { id: g.matchId },
              select: { tournament_rounds: { select: { stage: true } } },
            });
            if (match.tournament_rounds.stage === "LEAGUE")
              await tx.match.update({
                where: { id: g.matchId },
                data: {
                  winnerId:
                    g.result === "1-0"
                      ? g.whiteId
                      : g.result === "0-1"
                        ? g.blackId
                        : null,
                },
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
