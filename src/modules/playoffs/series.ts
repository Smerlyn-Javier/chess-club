import {
  ensure,
  score,
  validateIds,
  type FinishedGame,
} from "../competition/types";
/** Standard folding prevents the two top seeds from meeting before the final. */
export function seedBracket(
  ids: readonly string[],
  alternative?: readonly number[],
): [string, string][] {
  validateIds(ids);
  ensure(
    [2, 4, 8, 16].includes(ids.length),
    "El cuadro admite 2, 4, 8 o 16 clasificados",
  );
  let seeds = [1, 2];
  while (seeds.length < ids.length) {
    const size = seeds.length * 2;
    seeds = seeds.flatMap((seed) => [seed, size + 1 - seed]);
  }
  if (alternative) {
    ensure(
      alternative.length === ids.length &&
        new Set(alternative).size === ids.length &&
        alternative.every(
          (x) => Number.isInteger(x) && x >= 1 && x <= ids.length,
        ),
      "Cuadro alternativo inválido",
    );
    seeds = [...alternative];
  }
  return seeds
    .filter((_, i) => i % 2 === 0)
    .map((seed, i) => [ids[seed - 1], ids[seeds[i * 2 + 1] - 1]]);
}
export function qualify(
  rows: readonly { position: number; playerId: string; tied: boolean }[],
  count: number,
) {
  ensure(
    [2, 4, 8, 16].includes(count) && rows.length >= count,
    "Cantidad de clasificados inválida",
  );
  const selected = [...rows]
    .sort((a, b) => a.position - b.position)
    .slice(0, count);
  ensure(
    selected.every((r) => !r.tied),
    "Clasificación o siembra pendiente de desempate",
  );
  return selected.map((r) => r.playerId);
}
export function seriesWinner(
  pair: readonly [string, string],
  games: readonly (FinishedGame & { confirmed: boolean })[],
  scheduled: number,
  clinch = true,
) {
  validateIds(pair);
  ensure(
    Number.isInteger(scheduled) && scheduled > 0,
    "Cantidad de partidas inválida",
  );
  if (games.some((g) => !g.confirmed)) return null;
  let first = 0,
    second = 0;
  for (const g of games) {
    ensure(
      g.whiteId !== g.blackId &&
        pair.includes(g.whiteId) &&
        pair.includes(g.blackId),
      "Participantes de serie inválidos",
    );
    first += score(g.result, g.whiteId === pair[0]);
    second += score(g.result, g.whiteId === pair[1]);
  }
  const remaining = Math.max(0, scheduled - games.length);
  if ((!clinch && remaining > 0) || Math.abs(first - second) <= remaining)
    return null;
  return pair[first > second ? 0 : 1];
}
