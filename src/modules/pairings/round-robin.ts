import { ensure, validateIds, type Pair } from "../competition/types";
export interface Round {
  round: number;
  lap: number;
  bye: string | null;
  games: Pair[];
}
/** Input order is the published seed order. The fixed pivot alternates color. */
export function roundRobin(ids: readonly string[], laps = 1): Round[] {
  validateIds(ids);
  ensure(
    Number.isSafeInteger(laps) && laps > 0,
    "Cantidad de vueltas inválida",
  );
  const circle: (string | null)[] = [...ids];
  if (circle.length % 2) circle.unshift(null);
  const rounds: Round[] = [];
  for (let lap = 1; lap <= laps; lap++) {
    for (let r = 0; r < circle.length - 1; r++) {
      const round: Round = {
        lap,
        round: rounds.length + 1,
        bye: null,
        games: [],
      };
      for (let i = 0; i < circle.length / 2; i++) {
        const a = circle[i],
          b = circle[circle.length - i - 1];
        if (!a || !b) {
          round.bye = a ?? b;
          continue;
        }
        const swap = (i === 0 ? r : i) % 2 === lap % 2;
        round.games.push(
          swap ? { whiteId: b, blackId: a } : { whiteId: a, blackId: b },
        );
      }
      rounds.push(round);
      circle.splice(1, 0, circle.pop()!);
    }
  }
  return rounds;
}
