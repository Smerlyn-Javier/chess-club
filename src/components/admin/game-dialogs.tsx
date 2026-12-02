"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormSelect } from "@/components/ui/form-select";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { mutate, useMutation, type Choice } from "./forms";

/** Partida tal como la recibe la administración desde el servidor. */
export type AdminGame = {
  id: string;
  matchId: string;
  number: number;
  tournamentName: string;
  whiteId: string;
  blackId: string;
  whiteName: string;
  blackName: string;
  status: string;
  result?: string;
  reason?: string;
  scheduledAt?: string;
  playedAt?: string;
  pgn?: string;
  fen?: string;
  arbiterId?: string;
  arbiterName?: string;
  /** El usuario puede registrar o corregir el resultado. */
  canEditResult: boolean;
  /** El usuario puede reprogramar la partida o asignar árbitro. */
  canSchedule: boolean;
};

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: (message: string) => void;
};

export const resultChoices = [
  { value: "1-0", label: "1–0 · Ganan blancas" },
  { value: "0-1", label: "0–1 · Ganan negras" },
  { value: "1/2-1/2", label: "½–½ · Tablas" },
] as const;

export const reasonLabels: Record<string, string> = {
  CHECKMATE: "Jaque mate",
  RESIGNATION: "Rendición",
  TIME: "Tiempo",
  STALEMATE: "Ahogado",
  DRAW_AGREEMENT: "Acuerdo de tablas",
  THREEFOLD_REPETITION: "Triple repetición",
  FIFTY_MOVE_RULE: "Regla de 50 movimientos",
  INSUFFICIENT_MATERIAL: "Material insuficiente",
  FORFEIT: "Incomparecencia",
  ARBITER_DECISION: "Decisión arbitral",
  OTHER: "Otra o sin especificar",
};
const reasons = Object.entries(reasonLabels).map(([value, label]) => ({
  value,
  label,
}));

/** Convierte un instante ISO a "AAAA-MM-DDTHH:mm" en hora de Santo Domingo. */
export function localInput(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(+date)
    ? new Date(+date - 4 * 3600000).toISOString().slice(0, 16)
    : "";
}
const toInstant = (value: string) =>
  new Date(value.replace(" ", "T") + "-04:00").toISOString();

/** Muestra solo los errores: el éxito cierra el diálogo y se anuncia en la tabla. */
function Status({ text }: { text: string }) {
  return (
    <p role="status" className="text-sm text-destructive">
      {text === "Operación completada." ? "" : text}
    </p>
  );
}

/** Drawer para registrar, enviar o corregir el resultado de una partida. */
export function ResultSheet({
  open,
  onOpenChange,
  onDone,
  game,
  match,
  canManage,
}: DialogProps & {
  game?: AdminGame;
  match?: { id: string; players: Choice[] };
  canManage: boolean;
}) {
  const op = useMutation();
  const [result, setResult] = useState(game?.result ?? "");
  const [reason, setReason] = useState(game?.reason ?? "OTHER");
  const [whiteId, setWhiteId] = useState(match?.players[0]?.id ?? "");
  const confirmed = game?.status === "COMPLETED";
  const white =
    game?.whiteName ?? match?.players.find((p) => p.id === whiteId)?.name;
  const black =
    game?.blackName ?? match?.players.find((p) => p.id !== whiteId)?.name;
  const winners: Record<string, string | undefined> = {
    "1-0": white,
    "0-1": black,
  };
  const title = match
    ? "Registrar partida ya jugada"
    : confirmed
      ? "Corregir resultado"
      : game?.result
        ? "Editar resultado"
        : "Registrar resultado";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!result) return;
    const fields = new FormData(event.currentTarget);
    const date = String(fields.get("playedAt") ?? "");
    const confirm =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "confirm";
    void op
      .run(async () => {
        const data = {
          result,
          reason,
          playedAt: date ? toInstant(date) : null,
          pgn: String(fields.get("pgn") ?? "").trim() || null,
          fen: String(fields.get("fen") ?? "").trim() || null,
        };
        if (match)
          await mutate("matches/" + match.id + "/games", { ...data, whiteId });
        else if (game)
          await mutate(
            "games/" + game.id + (confirmed ? "/revisions" : "/results"),
            {
              ...data,
              ...(confirmed
                ? { revisionReason: String(fields.get("revisionReason")) }
                : { confirm }),
            },
          );
      })
      .then((ok) => {
        if (!ok) return;
        onOpenChange(false);
        onDone?.(
          confirmed
            ? "Corrección registrada."
            : confirm || match
              ? "Resultado guardado y confirmado."
              : "Resultado enviado para confirmación.",
        );
      });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <form className="flex h-full flex-col" onSubmit={submit}>
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>
              {game
                ? `${game.whiteName} (blancas) vs. ${game.blackName} (negras)`
                : match?.players.map((p) => p.name).join(" vs. ")}
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="grid content-start gap-4">
            {match && (
              <label>
                Blancas
                <FormSelect
                  label="Blancas"
                  value={whiteId}
                  onValueChange={setWhiteId}
                  choices={match.players.map((player) => ({
                    value: player.id,
                    label: player.name,
                  }))}
                />
              </label>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Resultado
                <FormSelect
                  label="Resultado"
                  value={result}
                  onValueChange={(value) => {
                    if ((value === "1/2-1/2") !== (result === "1/2-1/2"))
                      setReason("OTHER");
                    setResult(value);
                  }}
                  required
                  choices={resultChoices.map((choice) => {
                    const winner = winners[choice.value];
                    return {
                      ...choice,
                      label: winner
                        ? `${choice.label} (${winner})`
                        : choice.label,
                    };
                  })}
                />
              </label>
              <label>
                Finalización
                <FormSelect
                  label="Finalización"
                  value={reason}
                  onValueChange={setReason}
                  choices={reasons}
                />
              </label>
            </div>
            <label>
              Fecha real (Santo Domingo)
              <DateField
                label="Fecha real (Santo Domingo)"
                withTime
                name="playedAt"
                required={!confirmed || !!game?.playedAt}
                defaultValue={localInput(game?.playedAt)}
              />
            </label>
            <label>
              PGN opcional
              <Textarea
                name="pgn"
                rows={6}
                maxLength={65536}
                defaultValue={game?.pgn}
                className="font-mono text-xs"
              />
            </label>
            <label>
              FEN opcional
              <Input
                name="fen"
                maxLength={120}
                defaultValue={game?.fen}
                className="font-mono text-xs"
              />
            </label>
            {confirmed && (
              <label>
                Motivo de la corrección
                <Input
                  required
                  name="revisionReason"
                  minLength={5}
                  maxLength={500}
                />
                <small className="font-normal">
                  El resultado anterior se conserva en el historial.
                </small>
              </label>
            )}
            <Status text={op.status} />
          </SheetBody>
          <SheetFooter>
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </SheetClose>
            {!match && !confirmed && (
              <Button
                type="submit"
                variant="outline"
                disabled={op.busy || !result}
              >
                Enviar resultado
              </Button>
            )}
            {(match || confirmed || canManage) && (
              <Button type="submit" value="confirm" disabled={op.busy || !result}>
                {confirmed ? "Guardar corrección" : "Guardar y confirmar"}
              </Button>
            )}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** Diálogo para reprogramar una partida y asignar su árbitro. */
export function ScheduleDialog({
  open,
  onOpenChange,
  onDone,
  game,
  arbiters,
}: DialogProps & { game: AdminGame; arbiters: Choice[] }) {
  const op = useMutation();
  const original = localInput(game.scheduledAt);
  const currentArbiter = game.arbiterId ?? "";
  const [at, setAt] = useState(original);
  const [arbiter, setArbiter] = useState(currentArbiter);
  const changed = (at && at !== original) || arbiter !== currentArbiter;
  const eligible = arbiters.filter(
    (a) => a.id !== game.whiteId && a.id !== game.blackId,
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void op
              .run(() =>
                mutate(
                  "games/" + game.id,
                  {
                    ...(at && at !== original
                      ? { scheduledAt: toInstant(at) }
                      : {}),
                    ...(arbiter === currentArbiter
                      ? {}
                      : { arbiterId: arbiter || null }),
                  },
                  "PATCH",
                ),
              )
              .then((ok) => {
                if (!ok) return;
                onOpenChange(false);
                onDone?.("Programación actualizada.");
              });
          }}
        >
          <DialogHeader>
            <DialogTitle>Programar partida</DialogTitle>
            <DialogDescription>
              {game.whiteName} vs. {game.blackName} · {game.tournamentName}
            </DialogDescription>
          </DialogHeader>
          <label>
            Horario (Santo Domingo)
            <DateField
              label="Horario (Santo Domingo)"
              withTime
              value={at}
              onValueChange={setAt}
            />
          </label>
          <label>
            Árbitro
            <FormSelect
              label="Árbitro"
              value={arbiter}
              onValueChange={setArbiter}
              choices={[
                { value: "", label: "Sin asignar" },
                ...eligible.map((a) => ({ value: a.id, label: a.name })),
              ]}
            />
          </label>
          <Status text={op.status} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={op.busy || !changed}>
              Guardar programación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Diálogo para crear una nueva partida programada dentro de un enfrentamiento. */
export function NewGameDialog({
  open,
  onOpenChange,
  onDone,
  matchId,
  players,
}: DialogProps & { matchId: string; players: Choice[] }) {
  const op = useMutation();
  const [whiteId, setWhiteId] = useState(players[0]?.id ?? "");
  const [at, setAt] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void op
              .run(() =>
                mutate("matches/" + matchId + "/games", {
                  whiteId,
                  scheduledAt: toInstant(at),
                }),
              )
              .then((ok) => {
                if (!ok) return;
                onOpenChange(false);
                setAt("");
                onDone?.("Partida programada.");
              });
          }}
        >
          <DialogHeader>
            <DialogTitle>Programar partida</DialogTitle>
            <DialogDescription>
              Añade la siguiente partida de la serie.
            </DialogDescription>
          </DialogHeader>
          <label>
            Blancas
            <FormSelect
              label="Blancas"
              value={whiteId}
              onValueChange={setWhiteId}
              choices={players.map((player) => ({
                value: player.id,
                label: player.name,
              }))}
            />
          </label>
          <label>
            Fecha y hora (Santo Domingo)
            <DateField
              label="Fecha y hora (Santo Domingo)"
              withTime
              required
              value={at}
              onValueChange={setAt}
            />
          </label>
          <Status text={op.status} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={op.busy || !at}>
              Guardar programación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Confirmación para retirar un resultado o cancelar una partida. */
export function RemoveGameDialog({
  open,
  onOpenChange,
  onDone,
  game,
  removeResult,
}: DialogProps & { game: AdminGame; removeResult: boolean }) {
  const op = useMutation();
  const [note, setNote] = useState("");
  const title = removeResult ? "Retirar resultado" : "Cancelar partida";
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {game.whiteName} vs. {game.blackName}.{" "}
            {removeResult
              ? "La partida volverá a estar programada. El resultado original quedará en el historial."
              : "La partida se cancelará y quedará fuera del calendario público y de los resultados vigentes."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label>
          Motivo
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            minLength={5}
            maxLength={500}
            placeholder="Mínimo 5 caracteres"
          />
        </label>
        <Status text={op.status} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={op.busy}>Volver</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={op.busy || note.trim().length < 5}
            onClick={(event) => {
              event.preventDefault();
              void op
                .run(() =>
                  mutate(
                    "games/" + game.id + (removeResult ? "/results" : ""),
                    { revisionReason: note },
                    "DELETE",
                  ),
                )
                .then((ok) => {
                  if (!ok) return;
                  onOpenChange(false);
                  setNote("");
                  onDone?.(
                    removeResult ? "Resultado retirado." : "Partida cancelada.",
                  );
                });
            }}
          >
            {title}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
