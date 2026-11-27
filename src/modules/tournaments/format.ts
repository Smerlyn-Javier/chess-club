import { ensure, validateIds } from "../competition/types";
import { roundRobin, type Round } from "../pairings/round-robin";
import { seedBracket } from "../playoffs/series";
export type TournamentFormat =
  "ROUND_ROBIN" | "LEAGUE_PLAYOFFS" | "SINGLE_ELIMINATION";
export interface TournamentStrategy {
  preview(orderedPlayers: readonly string[], laps: number): Round[];
}
const league: TournamentStrategy = { preview: roundRobin };
const elimination: TournamentStrategy = {
  preview(ids, laps) {
    validateIds(ids);
    ensure(laps === 1, "La eliminación directa utiliza una sola vuelta");
    ensure(ids.length <= 16, "El cuadro admite hasta dieciséis participantes");
    const size = 2 ** Math.ceil(Math.log2(ids.length));
    const seats = Array.from({ length: size }, (_, i) => String(i + 1));
    // Each series is a separate pairing. A bye advances its player without creating a game.
    return seedBracket(seats).map(([left, right]) => {
      const whiteId = ids[Number(left) - 1],
        blackId = ids[Number(right) - 1];
      return {
        round: 1,
        lap: 1,
        bye: blackId ? null : whiteId,
        games: blackId ? [{ whiteId, blackId }] : [],
      };
    });
  },
};
export const tournamentStrategies: Record<
  TournamentFormat,
  TournamentStrategy
> = {
  ROUND_ROBIN: league,
  LEAGUE_PLAYOFFS: league,
  SINGLE_ELIMINATION: elimination,
};
