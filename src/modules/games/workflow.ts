import { ensure, score, type Result } from "../competition/types";
const tournament: Record<string, readonly string[]> = {
  DRAFT: ["REGISTRATION_OPEN", "CANCELLED"],
  REGISTRATION_OPEN: ["REGISTRATION_CLOSED", "CANCELLED"],
  REGISTRATION_CLOSED: ["REGISTRATION_OPEN", "SCHEDULED", "CANCELLED"],
  SCHEDULED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
};
const game: Record<string, readonly string[]> = {
  SCHEDULED: ["IN_PROGRESS", "POSTPONED", "CANCELLED"],
  POSTPONED: ["SCHEDULED", "CANCELLED"],
  IN_PROGRESS: ["RESULT_SUBMITTED", "POSTPONED", "DISPUTED", "CANCELLED"],
  RESULT_SUBMITTED: ["RESULT_CONFIRMED", "DISPUTED"],
  DISPUTED: ["IN_PROGRESS", "RESULT_SUBMITTED", "CANCELLED"],
  RESULT_CONFIRMED: ["COMPLETED"],
};
export function validateTransition(
  kind: "game" | "tournament",
  from: string,
  to: string,
) {
  ensure(
    (kind === "game" ? game : tournament)[from]?.includes(to),
    "Transición de estado inválida",
  );
}
export const terminations = [
  "CHECKMATE",
  "RESIGNATION",
  "TIME",
  "STALEMATE",
  "DRAW_AGREEMENT",
  "THREEFOLD_REPETITION",
  "FIFTY_MOVE_RULE",
  "INSUFFICIENT_MATERIAL",
  "FORFEIT",
  "ARBITER_DECISION",
  "OTHER",
] as const;
export function validateResult(result: Result, termination: string) {
  const draw = score(result) === 0.5;
  ensure(
    terminations.some((t) => t === termination),
    "Razón de finalización inválida",
  );
  if (["CHECKMATE", "RESIGNATION", "FORFEIT"].includes(termination))
    ensure(!draw, "La finalización requiere un ganador");
  if (
    [
      "STALEMATE",
      "DRAW_AGREEMENT",
      "THREEFOLD_REPETITION",
      "FIFTY_MOVE_RULE",
      "INSUFFICIENT_MATERIAL",
    ].includes(termination)
  )
    ensure(draw, "La finalización requiere tablas");
}
