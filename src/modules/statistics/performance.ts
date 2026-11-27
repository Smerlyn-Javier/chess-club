import { ensure, score, type FinishedGame } from "../competition/types";
import { expectedScore } from "../ratings/elo";

export interface StatisticalGame extends FinishedGame {
  id: string;
  confirmed: boolean;
  administrative: boolean;
  playedAt: Date | null;
  modality: string;
  seasonId?: string | null;
  termination: string;
  startedAt?: Date | null;
  endedAt?: Date | null;
}
function chronological(a: StatisticalGame, b: StatisticalGame) {
  return (
    (a.playedAt?.getTime() ?? -Infinity) -
      (b.playedAt?.getTime() ?? -Infinity) || a.id.localeCompare(b.id)
  );
}
function summary(scores: number[]) {
  const total = scores.length;
  const wins = scores.filter((s) => s === 1).length,
    draws = scores.filter((s) => s === 0.5).length;
  return {
    total,
    wins,
    draws,
    losses: total - wins - draws,
    winRate: total ? wins / total : 0,
    scorePercentage: total ? ((wins + draws / 2) * 100) / total : 0,
  };
}
export function playerStatistics(
  id: string,
  all: readonly StatisticalGame[],
  timezone = "America/Santo_Domingo",
) {
  const games = all
    .filter(
      (g) =>
        g.confirmed &&
        !g.administrative &&
        (g.whiteId === id || g.blackId === id),
    )
    .sort(chronological);
  const points = (g: StatisticalGame) => score(g.result, g.whiteId === id);
  const by = (key: (g: StatisticalGame) => string | null) => {
    const buckets = new Map<string, number[]>();
    for (const g of games) {
      const k = key(g);
      if (k === null) continue;
      const values = buckets.get(k);
      if (values) values.push(points(g));
      else buckets.set(k, [points(g)]);
    }
    return Object.fromEntries([...buckets].map(([k, v]) => [k, summary(v)]));
  };
  let currentWinStreak = 0,
    bestWinStreak = 0;
  for (const g of games) {
    if (!g.playedAt) continue;
    currentWinStreak = points(g) === 1 ? currentWinStreak + 1 : 0;
    bestWinStreak = Math.max(bestWinStreak, currentWinStreak);
  }
  const month = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
  });
  return {
    ...summary(games.map(points)),
    currentWinStreak,
    bestWinStreak,
    white: summary(games.filter((g) => g.whiteId === id).map(points)),
    black: summary(games.filter((g) => g.blackId === id).map(points)),
    monthly: by((g) => (g.playedAt ? month.format(g.playedAt) : null)),
    seasons: by((g) => g.seasonId ?? "SIN_TEMPORADA"),
    modalities: by((g) => g.modality),
    terminations: by((g) => g.termination),
  };
}
export function headToHead(
  first: { id: string; rating: number },
  second: { id: string; rating: number },
  all: readonly StatisticalGame[],
) {
  ensure(first.id !== second.id, "Seleccione dos jugadores distintos");
  const games = all
    .filter(
      (g) =>
        g.confirmed &&
        !g.administrative &&
        ((g.whiteId === first.id && g.blackId === second.id) ||
          (g.whiteId === second.id && g.blackId === first.id)),
    )
    .sort(chronological);
  return {
    first,
    second,
    ratingDifference: first.rating - second.rating,
    expectedScore: expectedScore(first.rating, second.rating),
    performance: playerStatistics(first.id, games),
    games,
    last: games.findLast((game) => game.playedAt) ?? null,
  };
}

export function tournamentStatistics(
  participantRatings: readonly number[],
  scheduledCount: number,
  all: readonly StatisticalGame[],
) {
  const confirmed = all.filter((g) => g.confirmed);
  ensure(
    Number.isSafeInteger(scheduledCount) && scheduledCount >= confirmed.length,
    "Total programado inválido",
  );
  const played = confirmed.filter((g) => !g.administrative);
  const durations = played.flatMap((g) =>
    g.startedAt && g.endedAt && +g.endedAt >= +g.startedAt
      ? [+g.endedAt - +g.startedAt]
      : [],
  );
  return {
    participants: participantRatings.length,
    scheduled: scheduledCount,
    completed: confirmed.length,
    pending: scheduledCount - confirmed.length,
    progress: scheduledCount ? confirmed.length / scheduledCount : 0,
    administrative: confirmed.length - played.length,
    whiteWins: played.filter((g) => g.result === "1-0").length,
    blackWins: played.filter((g) => g.result === "0-1").length,
    draws: played.filter((g) => g.result === "1/2-1/2").length,
    averageDurationMinutes: durations.length
      ? durations.reduce((a, b) => a + b, 0) / durations.length / 60000
      : null,
    averageRating: participantRatings.length
      ? participantRatings.reduce((a, b) => a + b, 0) /
        participantRatings.length
      : null,
  };
}
