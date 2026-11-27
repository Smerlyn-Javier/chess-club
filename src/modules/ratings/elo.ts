import {
  ensure,
  score,
  type FinishedGame,
  type Score,
} from "../competition/types";
export const ALGORITHM = "elo-400-symmetric-v1";
export type Pool = "GENERAL" | "BULLET" | "BLITZ" | "RAPID" | "CLASSICAL";
export function expectedScore(rating: number, opponent: number) {
  ensure(
    Number.isFinite(rating) && Number.isFinite(opponent),
    "Rating inválido",
  );
  return 1 / (1 + 10 ** ((opponent - rating) / 400));
}
export function eloChange(
  rating: number,
  opponent: number,
  actual: Score,
  k = 32,
) {
  ensure(
    [0, 0.5, 1].includes(actual) && Number.isFinite(k) && k > 0,
    "Parámetros ELO inválidos",
  );
  const delta = k * (actual - expectedScore(rating, opponent));
  return Math.sign(delta) * Math.round(Math.abs(delta)) || 0;
}
export interface RatedGame extends FinishedGame {
  id: string;
  playedAt: Date;
  modality: Pool;
  k: number;
  affectsRating: boolean;
  administrative: boolean;
  confirmed: boolean;
}
export interface RatingChange {
  playerId: string;
  opponentId: string;
  gameId: string;
  pool: Pool;
  before: number;
  opponentRating: number;
  after: number;
  delta: number;
  expected: number;
  actual: Score;
  k: number;
  playedAt: Date;
  algorithm: string;
}
export function replayRatings(
  games: readonly RatedGame[],
  initial: ReadonlyMap<string, number>,
  fallback = 1000,
) {
  const ratings = new Map<string, number>(),
    history: RatingChange[] = [];
  const seen = new Set<string>();
  const rated = games.filter(
    (g) => g.affectsRating && !g.administrative && g.confirmed,
  );
  ensure(
    rated.every((g) => Number.isFinite(g.playedAt.getTime())),
    "Fecha de partida inválida",
  );
  for (const g of rated.sort(
    (a, b) =>
      +a.playedAt - +b.playedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )) {
    ensure(
      !seen.has(g.id) && g.whiteId !== g.blackId,
      "Partida duplicada o jugadores iguales",
    );
    seen.add(g.id);
    for (const pool of new Set<Pool>(["GENERAL", g.modality])) {
      const current = (id: string) =>
        ratings.get(pool + ":" + id) ?? initial.get(id) ?? fallback;
      const white = current(g.whiteId),
        black = current(g.blackId);
      const actual = score(g.result);
      const delta = eloChange(white, black, actual, g.k);
      for (const isWhite of [true, false]) {
        const [playerId, opponentId, before, opponentRating, variation] =
          isWhite
            ? ([g.whiteId, g.blackId, white, black, delta] as const)
            : ([g.blackId, g.whiteId, black, white, -delta] as const);
        const after = before + variation;
        history.push({
          playerId,
          opponentId,
          before,
          opponentRating,
          after,
          delta: variation,
          pool,
          gameId: g.id,
          expected: expectedScore(before, opponentRating),
          actual: score(g.result, isWhite),
          k: g.k,
          playedAt: g.playedAt,
          algorithm: ALGORITHM,
        });
        ratings.set(pool + ":" + playerId, after);
      }
    }
  }
  return history;
}
