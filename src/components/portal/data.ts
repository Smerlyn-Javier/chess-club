import { readResource } from "@/modules/persistence/service";
export type Row = Record<string, unknown>;
export function list(value: unknown): Row[] {
  return Array.isArray(value)
    ? value.filter((v) => v && typeof v === "object")
    : [];
}
export function record(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
}
export function str(row: Row, key: string, fallback = "—") {
  const x = row[key];
  return typeof x === "string" || typeof x === "number" ? String(x) : fallback;
}
export const formats: Record<string, string> = {
  ROUND_ROBIN: "Todos contra todos",
  LEAGUE_PLAYOFFS: "Liga con playoffs",
  SINGLE_ELIMINATION: "Eliminación directa",
  DRAFT: "Borrador",
  IN_PROGRESS: "En curso",
  COMPLETED: "Finalizado",
  SCHEDULED: "Programado",
  REGISTRATION_OPEN: "Inscripción abierta",
  REGISTRATION_CLOSED: "Inscripción cerrada",
  CANCELLED: "Cancelado",
  RESULT_SUBMITTED: "Por confirmar",
  RESULT_CONFIRMED: "Confirmado",
  POSTPONED: "Aplazado",
  DISPUTED: "En disputa",
  RAPID: "Rápido",
  CLASSICAL: "Clásico",
  BLITZ: "Blitz",
  BULLET: "Bala",
  GENERAL: "General",
};
export function date(value: unknown, time = false) {
  if (!value) return "Por definir";
  const d = new Date(String(value));
  return Number.isFinite(+d)
    ? new Intl.DateTimeFormat("es-DO", {
        timeZone: "America/Santo_Domingo",
        dateStyle: "medium",
        ...(time ? { timeStyle: "short" } : {}),
      }).format(d)
    : "Por definir";
}
export async function get(
  path: string,
  params: Record<string, string> = {},
  userId?: string,
): Promise<unknown> {
  return await readResource(
    path.split("/"),
    new URLSearchParams(params),
    userId,
  );
}
