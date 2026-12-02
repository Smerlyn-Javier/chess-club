import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const gameStatus: Record<string, { label: string; className: string }> = {
  SCHEDULED: { label: "Programada", className: "border-border bg-transparent text-foreground" },
  IN_PROGRESS: { label: "En juego", className: "border-primary/30 bg-primary/10 text-primary" },
  POSTPONED: { label: "Aplazada", className: "border-warning/30 bg-warning/10 text-warning" },
  RESULT_SUBMITTED: { label: "Por confirmar", className: "border-warning/40 bg-warning/15 text-warning" },
  DISPUTED: { label: "En disputa", className: "border-destructive/30 bg-destructive/10 text-destructive" },
  COMPLETED: { label: "Confirmada", className: "border-transparent bg-primary text-primary-foreground" },
  CANCELLED: { label: "Cancelada", className: "border-border bg-muted text-muted-foreground line-through" },
};

export function GameStatusBadge({ status }: { status: string }) {
  const s = gameStatus[status] ?? { label: status, className: "" };
  return (
    <Badge variant="outline" className={cn("font-medium", s.className)}>
      {s.label}
    </Badge>
  );
}

/** "1-0" → "1–0", "1/2-1/2" → "½–½". */
export function formatResult(result?: string | null) {
  if (!result) return "";
  return result.replaceAll("1/2", "½").replace("-", "–");
}

export function stageLabel(stage: string, round: number) {
  if (stage === "THIRD_PLACE") return "Tercer lugar";
  if (stage === "PLAYOFF") return `Eliminatoria · Ronda ${round}`;
  return `Liga · Ronda ${round}`;
}
