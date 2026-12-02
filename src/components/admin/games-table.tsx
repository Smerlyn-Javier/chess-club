"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  MoreHorizontal,
  PencilLine,
  Trash2,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { mutate, type Choice } from "./forms";
import {
  RemoveGameDialog,
  ResultSheet,
  ScheduleDialog,
  reasonLabels,
  type AdminGame,
} from "./game-dialogs";
import { GameStatusBadge, formatResult } from "./status-badge";

export type GamesTableVariant = "games" | "results" | "calendar" | "match";

type Action =
  | { kind: "result"; game: AdminGame }
  | { kind: "schedule"; game: AdminGame }
  | { kind: "removeResult"; game: AdminGame }
  | { kind: "cancel"; game: AdminGame };

const formatter = new Intl.DateTimeFormat("es-DO", {
  timeZone: "America/Santo_Domingo",
  dateStyle: "medium",
  timeStyle: "short",
});
function when(value?: string) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isFinite(+d) ? formatter.format(d) : null;
}

function permissions(game: AdminGame, canManage: boolean, isAdmin: boolean) {
  const cancelled = game.status === "CANCELLED";
  const confirmed = game.status === "COMPLETED";
  const active = game.canEditResult && !cancelled;
  return {
    edit: active && (!confirmed || canManage),
    confirm: active && game.status === "RESULT_SUBMITTED",
    schedule: game.canSchedule,
    remove: active && canManage && (!confirmed || isAdmin),
  };
}

type Notice = { text: string; error?: boolean } | null;

function ConfirmButton({
  game,
  onDone,
}: {
  game: AdminGame;
  onDone: (notice: Notice) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await mutate("games/" + game.id + "/confirm", {});
          onDone({ text: "Resultado confirmado." });
          router.refresh();
        } catch (e) {
          onDone({
            text: e instanceof Error ? e.message : "No se pudo confirmar.",
            error: true,
          });
        } finally {
          setBusy(false);
        }
      }}
    >
      <CheckCircle2 aria-hidden="true" />
      Confirmar resultado
    </Button>
  );
}

export function GamesTable({
  rows,
  variant,
  canManage,
  isAdmin,
  arbiters = [],
  caption,
  empty = "No hay partidas para esta selección.",
}: {
  rows: AdminGame[];
  variant: GamesTableVariant;
  canManage: boolean;
  isAdmin: boolean;
  arbiters?: Choice[];
  caption: string;
  empty?: string;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const done = (text: string) => setNotice({ text });
  const close = (open: boolean) => !open && setAction(null);
  const showNumber = variant === "match";
  const showArbiter = variant === "calendar" || variant === "match";
  const showTournament = variant !== "match";
  const columns = 5 + Number(showNumber) + Number(showArbiter);

  return (
    <div className="grid gap-3">
      <p
        role="status"
        aria-live="polite"
        className={cn(
          "rounded-md border px-3 py-2 text-sm empty:hidden",
          notice?.error
            ? "border-destructive/30 bg-destructive/10 text-destructive"
            : "border-primary/30 bg-primary/10 text-primary",
        )}
      >
        {notice?.text}
      </p>
      <div className="data-table">
        <Table>
          <TableCaption className="sr-only">{caption}</TableCaption>
          <TableHeader>
            <TableRow>
              {showNumber && <TableHead scope="col" className="w-12">N.º</TableHead>}
              <TableHead scope="col">Partida</TableHead>
              <TableHead scope="col" className="hidden md:table-cell">
                {variant === "results" ? "Jugada" : "Fecha"}
              </TableHead>
              {showArbiter && (
                <TableHead scope="col" className="hidden lg:table-cell">
                  Árbitro
                </TableHead>
              )}
              <TableHead scope="col">Resultado</TableHead>
              <TableHead scope="col">Estado</TableHead>
              <TableHead scope="col" className="text-right">
                Acciones
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  className="py-10 text-center text-muted-foreground"
                >
                  {empty}
                </TableCell>
              </TableRow>
            )}
            {rows.map((game) => {
              const can = permissions(game, canManage, isAdmin);
              const date =
                variant === "results"
                  ? when(game.playedAt) ?? when(game.scheduledAt)
                  : when(game.scheduledAt) ?? when(game.playedAt);
              const hasMenu =
                can.edit || can.schedule || can.remove || variant !== "match";
              const label = `${game.whiteName} contra ${game.blackName}`;
              const primary = can.confirm ? (
                <ConfirmButton game={game} onDone={setNotice} />
              ) : variant === "calendar" && can.schedule ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAction({ kind: "schedule", game })}
                >
                  <CalendarClock aria-hidden="true" />
                  Programar
                </Button>
              ) : can.edit ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAction({ kind: "result", game })}
                >
                  <PencilLine aria-hidden="true" />
                  {game.result ? "Editar resultado" : "Registrar resultado"}
                </Button>
              ) : null;
              return (
                <TableRow
                  key={game.id}
                  className={game.status === "CANCELLED" ? "opacity-60" : undefined}
                >
                  {showNumber && (
                    <TableCell className="font-medium tabular-nums">
                      {game.number}
                    </TableCell>
                  )}
                  <TableCell className="min-w-56 whitespace-normal">
                    <div className="grid gap-0.5">
                      <span className="font-medium">
                        <span
                          aria-hidden="true"
                          className="mr-1.5 inline-block size-2.5 rounded-full border border-foreground/40 bg-white align-middle"
                        />
                        {game.whiteName}
                        <span className="px-1.5 text-muted-foreground">vs.</span>
                        <span
                          aria-hidden="true"
                          className="mr-1.5 inline-block size-2.5 rounded-full bg-foreground align-middle"
                        />
                        {game.blackName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {showTournament && game.tournamentName}
                        {showTournament && !showNumber && ` · Partida ${game.number}`}
                      </span>
                      <span className="text-xs text-muted-foreground md:hidden">
                        {date ?? "Fecha por definir"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {date ?? <span className="italic">Por definir</span>}
                  </TableCell>
                  {showArbiter && (
                    <TableCell className="hidden lg:table-cell">
                      {game.arbiterName ?? (
                        <span className="text-muted-foreground">Sin asignar</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    {game.result ? (
                      <div className="grid gap-0.5">
                        <span className="font-semibold tabular-nums">
                          {formatResult(game.result)}
                        </span>
                        {game.reason && (
                          <span className="text-xs text-muted-foreground">
                            {reasonLabels[game.reason] ?? game.reason}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <GameStatusBadge status={game.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {primary}
                      {hasMenu && (
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Más acciones para ${label}`}
                            >
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuLabel className="text-xs text-muted-foreground">
                              Partida {game.number}
                            </DropdownMenuLabel>
                            {can.edit && (
                              <DropdownMenuItem
                                onSelect={() => setAction({ kind: "result", game })}
                              >
                                <PencilLine />
                                {game.status === "COMPLETED"
                                  ? "Corregir resultado"
                                  : game.result
                                    ? "Editar resultado"
                                    : "Registrar resultado"}
                              </DropdownMenuItem>
                            )}
                            {can.schedule && (
                              <DropdownMenuItem
                                onSelect={() => setAction({ kind: "schedule", game })}
                              >
                                <CalendarClock />
                                Programar y asignar árbitro
                              </DropdownMenuItem>
                            )}
                            {variant !== "match" && (
                              <DropdownMenuItem asChild>
                                <Link href={"/admin/matches/" + game.matchId}>
                                  <ExternalLink />
                                  Abrir enfrentamiento
                                </Link>
                              </DropdownMenuItem>
                            )}
                            {can.remove && (
                              <>
                                <DropdownMenuSeparator />
                                {game.result && (
                                  <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() =>
                                      setAction({ kind: "removeResult", game })
                                    }
                                  >
                                    <Undo2 />
                                    Retirar resultado
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                  variant="destructive"
                                  onSelect={() => setAction({ kind: "cancel", game })}
                                >
                                  <Trash2 />
                                  Cancelar partida
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {action?.kind === "result" && (
        <ResultSheet
          key={action.game.id}
          open
          onOpenChange={close}
          onDone={done}
          game={action.game}
          canManage={canManage}
        />
      )}
      {action?.kind === "schedule" && (
        <ScheduleDialog
          key={action.game.id}
          open
          onOpenChange={close}
          onDone={done}
          game={action.game}
          arbiters={arbiters}
        />
      )}
      {(action?.kind === "removeResult" || action?.kind === "cancel") && (
        <RemoveGameDialog
          key={action.game.id + action.kind}
          open
          onOpenChange={close}
          onDone={done}
          game={action.game}
          removeResult={action.kind === "removeResult"}
        />
      )}
    </div>
  );
}
