import type {
  Prisma,
  Tournament,
  Club,
  Game,
} from "../../generated/prisma/client";
import {
  validateTransition,
  qualify,
  roundRobin,
  seedBracket,
  standings,
  seriesWinner,
  replayRatings,
  type Result,
  type Pool,
} from "../competition";
import { rules } from "./inputs";
import { reject } from "./access";

type Tx = Prisma.TransactionClient;
export const confirmed = (g: Game) =>
  g.status === "COMPLETED" || g.status === "RESULT_CONFIRMED";
export async function table(tx: Tx, t: Tournament) {
  const where = { clubId: t.clubId, tournamentId: t.id };
  const entries = await tx.entry.findMany({ where, orderBy: { seed: "asc" } });
  const players = await tx.player.findMany({
    where: { clubId: t.clubId, id: { in: entries.map((e) => e.playerId) } },
  });
  const ratings = await tx.rating.findMany({
    where: { clubId: t.clubId, pool: "GENERAL" },
  });
  const rounds = await tx.round.findMany({
    where: { ...where, stage: "LEAGUE" },
  });
  const matches = await tx.match.findMany({
    where: { ...where, roundId: { in: rounds.map((r) => r.id) } },
  });
  const games = await tx.game.findMany({
    where: {
      ...where,
      status: "COMPLETED",
      matchId: { in: matches.map((m) => m.id) },
    },
    orderBy: [{ playedAt: "asc" }, { id: "asc" }],
  });
  const config = rules.parse(t.rules);
  return standings(
    players.map((p) => ({
      id: p.id,
      rating:
        ratings.find((r) => r.playerId === p.id)?.rating ?? p.initialRating,
    })),
    games.map((g) => ({ ...g, result: g.result as Result })),
    {
      win: config.winPoints,
      draw: config.drawPoints,
      loss: config.lossPoints,
      tieBreaks: config.tieBreaks,
      allowRating: config.tieBreaks.includes("RATING"),
      manualOrder: config.manualOrder,
    },
  ).map((r) => ({
    ...r,
    name: players.find((p) => p.id === r.playerId)!.name,
  }));
}
export async function rebuild(tx: Tx, club: Club) {
  const where = { clubId: club.id };
  const [players, games, tournaments] = await Promise.all([
    tx.player.findMany({ where }),
    tx.game.findMany({ where: { ...where, status: "COMPLETED", rated: true } }),
    tx.tournament.findMany({ where }),
  ]);
  const modalities = new Map(
    tournaments.map((t) => [t.id, t.modality as Pool]),
  );
  const changes = replayRatings(
    games.map((g) => ({
      ...g,
      playedAt: g.playedAt!,
      result: g.result as Result,
      modality: modalities.get(g.tournamentId)!,
      k: g.kFactor,
      affectsRating: g.rated,
      administrative: ["FORFEIT", "ARBITER_DECISION"].includes(g.reason ?? ""),
      confirmed: true,
    })),
    new Map(players.map((p) => [p.id, p.initialRating])),
  );
  await tx.ratingHistory.deleteMany({ where });
  await tx.rating.deleteMany({ where });
  const history = changes.map((c) => ({
    ...where,
    playerId: c.playerId,
    opponentId: c.opponentId,
    gameId: c.gameId,
    pool: c.pool,
    before: c.before,
    opponentRating: c.opponentRating,
    after: c.after,
    expected: c.expected,
    score: c.actual,
    kFactor: c.k,
    version: c.algorithm,
    playedAt: c.playedAt,
  }));
  if (history.length) await tx.ratingHistory.createMany({ data: history });
  const last = new Map(
    changes.map((c) => [
      c.pool + c.playerId,
      { ...where, playerId: c.playerId, pool: c.pool, rating: c.after },
    ]),
  );
  if (last.size) await tx.rating.createMany({ data: [...last.values()] });
}
async function saveRound(
  tx: Tx,
  club: Club,
  t: Tournament,
  stage: string,
  number: number,
  byeId: string | null,
  pairs: { whiteId: string; blackId: string }[],
) {
  const base = { clubId: club.id, tournamentId: t.id };
  const round = await tx.round.create({
    data: { ...base, stage, number, byeId },
  });
  const series = stage !== "LEAGUE" ? rules.parse(t.rules).seriesGames : 1;
  for (const [i, p] of pairs.entries()) {
    const match = await tx.match.create({
      data: {
        ...base,
        roundId: round.id,
        playerA: p.whiteId,
        playerB: p.blackId,
        board: i + 1,
      },
    });
    await tx.game.createMany({
      data: Array.from({ length: series }, (_, j) => ({
        ...base,
        matchId: match.id,
        number: j + 1,
        kFactor: club.kFactor,
        rated: t.rated,
        ...(j % 2 ? { whiteId: p.blackId, blackId: p.whiteId } : p),
      })),
    });
  }
}
export async function pairings(
  tx: Tx,
  club: Club,
  t: Tournament,
  preview: boolean,
) {
  const where = { clubId: club.id, tournamentId: t.id };
  const entries = await tx.entry.findMany({ where, orderBy: { seed: "asc" } });
  const ids = entries.map((e) => e.playerId);
  const knockout = t.format === "SINGLE_ELIMINATION";
  const rounds = knockout
    ? [
        {
          round: 1,
          bye: null,
          games: seedBracket(ids, rules.parse(t.rules).alternativeSeeds).map(
            ([whiteId, blackId]) => ({ whiteId, blackId }),
          ),
        },
      ]
    : roundRobin(ids, t.legs);
  if (!preview && !(await tx.round.count({ where }))) {
    if (["COMPLETED", "CANCELLED"].includes(t.status))
      reject(409, "El torneo está cerrado");
    const workflow = [
      "DRAFT",
      "REGISTRATION_OPEN",
      "REGISTRATION_CLOSED",
      "SCHEDULED",
    ];
    const state = workflow.indexOf(t.status);
    if (state < 0) reject(409, "Estado incompatible con la generación");
    for (let i = state; i < workflow.length - 1; i++)
      validateTransition("tournament", workflow[i], workflow[i + 1]);
    await tx.tournament.update({
      where: { id: t.id },
      data: { status: "SCHEDULED" },
    });
    for (const r of rounds)
      await saveRound(
        tx,
        club,
        t,
        knockout ? "PLAYOFF" : "LEAGUE",
        r.round,
        r.bye,
        r.games,
      );
  }
  return rounds;
}
export async function playoffs(tx: Tx, club: Club, t: Tournament) {
  const config = rules.parse(t.rules);
  if (t.status === "CANCELLED") reject(409, "Torneo cancelado");
  if (t.championId) return t;
  if (t.format === "ROUND_ROBIN") reject(409, "El torneo no tiene playoffs");
  const where = { clubId: club.id, tournamentId: t.id };
  const latest = await tx.round.findFirst({
    where: { ...where, stage: "PLAYOFF" },
    orderBy: { number: "desc" },
  });
  let pairs: [string, string][];
  if (!latest) {
    if (t.format === "SINGLE_ELIMINATION") return pairings(tx, club, t, false);
    if (
      !(await tx.game.count({ where })) ||
      (await tx.game.count({
        where: { ...where, status: { notIn: ["COMPLETED", "CANCELLED"] } },
      }))
    )
      reject(409, "Faltan resultados confirmados");
    pairs = seedBracket(
      qualify(await table(tx, t), config.qualifiers),
      config.alternativeSeeds,
    );
  } else {
    const matches = await tx.match.findMany({
      where: { ...where, roundId: latest.id },
      orderBy: { board: "asc" },
    });
    const winners: string[] = [],
      losers: string[] = [];
    const bronze =
      matches.length === 1
        ? await tx.round.findFirst({
            where: { ...where, stage: "THIRD_PLACE" },
          })
        : null;
    const deciding = bronze
      ? [
          ...matches,
          ...(await tx.match.findMany({
            where: { ...where, roundId: bronze.id },
          })),
        ]
      : matches;
    for (const m of deciding) {
      const games = await tx.game.findMany({
        where: { ...where, matchId: m.id, status: { not: "CANCELLED" } },
      });
      if (games.some((g) => !confirmed(g)))
        reject(409, "Serie pendiente de confirmación");
      const winner = seriesWinner(
        [m.playerA, m.playerB],
        games.map((g) => ({
          ...g,
          result: g.result as Result,
          confirmed: true,
        })),
        rules.parse(t.rules).seriesGames,
      );
      if (!winner) reject(409, "Serie pendiente de desempate");
      if (m.roundId === latest.id) {
        winners.push(winner);
        losers.push(winner === m.playerA ? m.playerB : m.playerA);
      }
      await tx.match.update({
        where: { id: m.id },
        data: { winnerId: winner },
      });
    }
    if (winners.length === 1)
      return tx.tournament.update({
        where: { id: t.id },
        data: { championId: winners[0], status: "COMPLETED" },
      });
    if (winners.length === 2 && config.thirdPlace)
      await saveRound(tx, club, t, "THIRD_PLACE", latest.number + 1, null, [
        { whiteId: losers[0], blackId: losers[1] },
      ]);
    pairs = winners
      .filter((_, i) => i % 2 === 0)
      .map((w, i) => [w, winners[2 * i + 1]]);
  }
  return saveRound(
    tx,
    club,
    t,
    "PLAYOFF",
    (latest?.number ?? 0) + 1,
    null,
    pairs.map(([whiteId, blackId]) => ({ whiteId, blackId })),
  );
}
