"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormSelect } from "@/components/ui/form-select";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { mutate, useMutation, type Choice } from "./forms";

const results = [
  { value: "1-0", label: "1–0 · Ganan blancas" },
  { value: "0-1", label: "0–1 · Ganan negras" },
  { value: "1/2-1/2", label: "½–½ · Tablas" },
] as const;

const reasons = Object.entries({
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
}).map(([value, label]) => ({ value, label }));

function dateInput(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(+date)
    ? new Date(+date - 4 * 3600000).toISOString().slice(0, 16)
    : "";
}

type Game = {
  id: string;
  status: string;
  whiteName: string;
  blackName: string;
  result?: string;
  reason?: string;
  playedAt?: string;
  pgn?: string;
  fen?: string;
};

function RemoveGame({
  game,
  removeResult,
}: {
  game: Game;
  removeResult: boolean;
}) {
  const op = useMutation();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const title = removeResult ? "Retirar resultado" : "Eliminar partida";
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline">
          {title}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {removeResult
              ? "La partida volverá a estar programada. El resultado original quedará en el historial."
              : "La partida se cancelará y quedará fuera del calendario público y los resultados vigentes."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label>
          Motivo
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            minLength={5}
            maxLength={500}
          />
        </label>
        <p role="status">{op.status}</p>
        <AlertDialogFooter>
          <AlertDialogCancel>Volver</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={op.busy || note.trim().length < 5}
            onClick={(event) => {
              event.preventDefault();
              void op.run(async () => {
                await mutate(
                  "games/" + game.id + (removeResult ? "/results" : ""),
                  { revisionReason: note },
                  "DELETE",
                );
                setOpen(false);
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

function ResultEditor({
  game,
  match,
  canManage,
}: {
  game?: Game;
  match?: { id: string; players: Choice[] };
  canManage: boolean;
}) {
  const op = useMutation();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(game?.result ?? "");
  const [reason, setReason] = useState(game?.reason ?? "OTHER");
  const [whiteId, setWhiteId] = useState(match?.players[0]?.id ?? "");
  const confirmed = game?.status === "COMPLETED";
  const white =
    game?.whiteName ?? match?.players.find((p) => p.id === whiteId)?.name;
  const black =
    game?.blackName ?? match?.players.find((p) => p.id !== whiteId)?.name;
  const winners = { "1-0": white, "0-1": black, "1/2-1/2": undefined };
  const label = match
    ? "Registrar partida ya jugada"
    : game?.result
      ? "Editar resultado"
      : "Registrar resultado";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!result) return;
    const fields = new FormData(event.currentTarget);
    const date = fields.get("playedAt");
    const confirm =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "confirm";
    void op.run(async () => {
      const data = {
        result,
        reason,
        playedAt: date
          ? new Date(String(date).replace(" ", "T") + "-04:00").toISOString()
          : null,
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
      setOpen(false);
    });
  }
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button type="button" variant="outline">
          {label}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <form className="fields pt-3" onSubmit={submit}>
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
              choices={results.map((choice) => {
                const winner = winners[choice.value];
                return {
                  ...choice,
                  label: winner ? `${choice.label} (${winner})` : choice.label,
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
          <label>
            Fecha real (Santo Domingo)
            <DateField
              label="Fecha real (Santo Domingo)"
              withTime
              name="playedAt"
              required={!confirmed || !!game.playedAt}
              defaultValue={dateInput(game?.playedAt)}
            />
          </label>
          <label>
            PGN opcional
            <Textarea name="pgn" maxLength={65536} defaultValue={game?.pgn} />
          </label>
          <label>
            FEN opcional
            <Input name="fen" maxLength={120} defaultValue={game?.fen} />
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
            </label>
          )}
          <div className="flex flex-wrap gap-2">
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
          </div>
        </form>
      </CollapsibleContent>
      <p role="status">{op.status}</p>
    </Collapsible>
  );
}

export function ResultForm({
  game,
  canManage,
  isAdmin,
}: {
  game: Game;
  canManage: boolean;
  isAdmin: boolean;
}) {
  const op = useMutation();
  if (game.status === "CANCELLED")
    return <Badge variant="outline">Cancelada</Badge>;
  const confirmed = game.status === "COMPLETED";
  const canEdit = !confirmed || canManage;
  const canRemove = canManage && (!confirmed || isAdmin);
  return (
    <div className="stack">
      {confirmed && <Badge>Resultado confirmado</Badge>}
      {canEdit && (
        <ResultEditor
          key={JSON.stringify(game)}
          game={game}
          canManage={canManage}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {game.status === "RESULT_SUBMITTED" && (
          <Button
            onClick={() =>
              op.run(() => mutate("games/" + game.id + "/confirm", {}))
            }
            disabled={op.busy}
          >
            Confirmar resultado
          </Button>
        )}
        {canRemove && game.result && (
          <RemoveGame game={game} removeResult />
        )}
        {canRemove && (
          <RemoveGame game={game} removeResult={false} />
        )}
      </div>
      <p role="status">{op.status}</p>
    </div>
  );
}

export function ManualMatchResult({
  id,
  players,
}: {
  id: string;
  players: Choice[];
}) {
  return <ResultEditor match={{ id, players }} canManage />;
}

export function ScheduleMatchGame({
  id,
  players,
}: {
  id: string;
  players: Choice[];
}) {
  const op = useMutation();
  const [open, setOpen] = useState(false);
  const [whiteId, setWhiteId] = useState(players[0]?.id ?? "");
  const [at, setAt] = useState("");
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button type="button" variant="outline">
          Programar partida
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <form
          className="fields pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void op.run(async () => {
              await mutate("matches/" + id + "/games", {
                whiteId,
                scheduledAt: new Date(
                  at.replace(" ", "T") + "-04:00",
                ).toISOString(),
              });
              setOpen(false);
            });
          }}
        >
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
          <Button disabled={op.busy}>Guardar programación</Button>
        </form>
      </CollapsibleContent>
      <p role="status">{op.status}</p>
    </Collapsible>
  );
}
