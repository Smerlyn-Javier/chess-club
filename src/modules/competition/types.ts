export type Result = "1-0" | "0-1" | "1/2-1/2";
export type Score = 0 | 0.5 | 1;
export interface Pair {
  whiteId: string;
  blackId: string;
}
export interface FinishedGame extends Pair {
  result: Result;
}
export class DomainError extends Error {}
export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DomainError(message);
}
export function score(result: Result, white = true): Score {
  ensure(["1-0", "0-1", "1/2-1/2"].includes(result), "Resultado inválido");
  if (result === "1/2-1/2") return 0.5;
  return (result === "1-0") === white ? 1 : 0;
}
export function validateIds(ids: readonly string[]) {
  ensure(
    ids.length >= 2 && ids.every(Boolean) && new Set(ids).size === ids.length,
    "Se requieren al menos dos participantes distintos",
  );
}
