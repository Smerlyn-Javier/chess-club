import { ensure, score, type FinishedGame } from "../competition/types";
export type TieBreak =
  | "HEAD_TO_HEAD"
  | "WINS"
  | "SONNEBORN_BERGER"
  | "BUCHHOLZ"
  | "RATING"
  | "MANUAL";
export interface Rules {
  win?: number;
  draw?: number;
  loss?: number;
  tieBreaks?: readonly TieBreak[];
  allowRating?: boolean;
  allowBuchholz?: boolean;
  manualOrder?: readonly string[];
}
export interface Entrant {
  id: string;
  rating: number;
}
export function standings(
  players: readonly Entrant[],
  games: readonly FinishedGame[],
  options: Rules = {},
) {
  const criteria = options.tieBreaks ?? [
    "HEAD_TO_HEAD",
    "WINS",
    "SONNEBORN_BERGER",
  ];
  ensure(
    !criteria.includes("RATING") || options.allowRating,
    "El reglamento debe admitir el rating",
  );
  ensure(
    !criteria.includes("BUCHHOLZ") || options.allowBuchholz,
    "Buchholz incompatible con el formato",
  );
  const scoring = [options.loss ?? 0, options.draw ?? 0.5, options.win ?? 1];
  ensure(
    scoring.every((p) => Number.isFinite(p) && Number.isSafeInteger(p * 100)),
    "La puntuación admite dos decimales",
  );
  const rows = players.map(({ id, rating }) => ({
    playerId: id,
    rating,
    points: 0,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    performance: 0,
    form: [] as string[],
    tiebreak: [] as (number | null)[],
    position: 0,
    tied: false,
  }));
  const index = new Map(rows.map((r) => [r.playerId, r]));
  ensure(index.size === players.length, "Participante duplicado");
  const encounters = new Map(
    players.map((p) => [
      p.id,
      [] as { id: string; actual: number; points: number }[],
    ]),
  );
  for (const game of games) {
    ensure(game.whiteId !== game.blackId, "Jugadores iguales");
    for (const white of [true, false]) {
      const [id, opp] = white
        ? [game.whiteId, game.blackId]
        : [game.blackId, game.whiteId];
      const row = index.get(id);
      ensure(row && index.has(opp), "Jugador no inscrito");
      const actual = score(game.result, white),
        pts = scoring[actual * 2];
      row.played++;
      if (actual === 1) row.wins++;
      else if (actual === 0) row.losses++;
      else row.draws++;
      row.form = [
        ...row.form.slice(-4),
        actual === 1 ? "V" : actual === 0 ? "D" : "T",
      ];
      row.points = Math.round((row.points + pts) * 100) / 100;
      row.performance = (row.wins + row.draws / 2) / row.played;
      encounters.get(id)!.push({ id: opp, actual, points: pts });
    }
  }
  type Row = (typeof rows)[number];
  function partition(group: Row[], value: (r: Row) => number) {
    const buckets = new Map<number, Row[]>();
    for (const row of group) {
      const v = value(row),
        bucket = buckets.get(v);
      if (bucket) bucket.push(row);
      else buckets.set(v, [row]);
    }
    return [...buckets].sort(([a], [b]) => b - a).map(([, bucket]) => bucket);
  }
  let groups = partition(rows, (r) => r.points);
  for (const criterion of criteria) {
    groups = groups.flatMap((group) => {
      if (group.length === 1) return [group];
      const ids = new Set(group.map((r) => r.playerId));
      const miniCounts = group.flatMap((r) =>
        [...ids]
          .filter((id) => id !== r.playerId)
          .map(
            (id) =>
              encounters.get(r.playerId)!.filter((g) => g.id === id).length,
          ),
      );
      if (
        criterion === "HEAD_TO_HEAD" &&
        (!miniCounts[0] || new Set(miniCounts).size !== 1)
      )
        return [group];
      if (
        criterion === "MANUAL" &&
        (!options.manualOrder ||
          new Set(options.manualOrder).size !== options.manualOrder.length ||
          group.some((r) => !options.manualOrder!.includes(r.playerId)))
      )
        return [group];
      return partition(group, (r) => {
        const games = encounters.get(r.playerId)!;
        let v: number;
        switch (criterion) {
          case "HEAD_TO_HEAD":
            v =
              games.reduce(
                (n, g) => n + (ids.has(g.id) ? Math.round(g.points * 100) : 0),
                0,
              ) / 100;
            break;
          case "WINS":
            v = r.wins;
            break;
          case "SONNEBORN_BERGER":
            v =
              games.reduce(
                (n, g) =>
                  n + Math.round(index.get(g.id)!.points * 100) * g.actual,
                0,
              ) / 100;
            break;
          case "BUCHHOLZ":
            v =
              games.reduce(
                (n, g) => n + Math.round(index.get(g.id)!.points * 100),
                0,
              ) / 100;
            break;
          case "RATING":
            v = r.rating;
            break;
          case "MANUAL":
            v = -options.manualOrder!.indexOf(r.playerId);
            break;
          default:
            throw new Error("Criterio desconocido");
        }
        r.tiebreak.push(v);
        return v;
      });
    });
  }
  let pos = 1;
  for (const group of groups) {
    for (const r of group) {
      r.position = pos;
      r.tied = group.length > 1;
    }
    pos += group.length;
  }
  return groups.flat();
}
