"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  ChevronRight,
  ClipboardCheck,
  GitFork,
  MoreHorizontal,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import type { Choice } from "./forms";
import { NewGameDialog, ResultSheet } from "./game-dialogs";

export type AdminMatch = {
  id: string;
  tournamentId: string;
  tournamentName: string;
  playerAName: string;
  playerBName: string;
  stage: string;
  round: number;
  scheduledAt?: string;
  games: number;
  winnerName?: string;
};

const formatter = new Intl.DateTimeFormat("es-DO", {
  timeZone: "America/Santo_Domingo",
  dateStyle: "medium",
  timeStyle: "short",
});

export function stageLabel(stage: string, round: number) {
  if (stage === "THIRD_PLACE") return "Tercer lugar";
  if (stage === "PLAYOFF") return `Eliminatoria · Ronda ${round}`;
  return `Liga · Ronda ${round}`;
}

export function MatchesTable({
  rows,
  caption,
  empty = "No hay enfrentamientos para esta selección.",
}: {
  rows: AdminMatch[];
  caption: string;
  empty?: string;
}) {
  return (
    <div className="data-table">
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Enfrentamiento</TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              Torneo
            </TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">
              Fase
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              Próxima partida
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell text-center">
              Partidas
            </TableHead>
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
                colSpan={7}
                className="py-10 text-center text-muted-foreground"
              >
                {empty}
              </TableCell>
            </TableRow>
          )}
          {rows.map((m) => {
            const next = m.scheduledAt
              ? formatter.format(new Date(m.scheduledAt))
              : null;
            return (
              <TableRow key={m.id}>
                <TableCell className="min-w-52 whitespace-normal">
                  <Link
                    href={"/admin/matches/" + m.id}
                    className="grid gap-0.5 hover:no-underline"
                  >
                    <span className="font-medium hover:underline">
                      {m.playerAName}
                      <span className="px-1.5 text-muted-foreground">vs.</span>
                      {m.playerBName}
                    </span>
                    <span className="text-xs text-muted-foreground md:hidden">
                      {m.tournamentName}
                    </span>
                    <span className="text-xs text-muted-foreground sm:hidden">
                      {stageLabel(m.stage, m.round)}
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="hidden max-w-56 truncate md:table-cell">
                  {m.tournamentName}
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {stageLabel(m.stage, m.round)}
                </TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">
                  {next ?? <span className="italic">Por definir</span>}
                </TableCell>
                <TableCell className="hidden text-center tabular-nums lg:table-cell">
                  {m.games}
                </TableCell>
                <TableCell>
                  {m.winnerName ? (
                    <Badge className="gap-1">
                      <Trophy aria-hidden="true" />
                      {m.winnerName}
                    </Badge>
                  ) : (
                    <Badge variant="outline">
                      {m.games ? "En disputa" : "Pendiente"}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Button asChild size="sm" variant="outline">
                      <Link href={"/admin/matches/" + m.id}>
                        Gestionar
                        <ChevronRight aria-hidden="true" />
                      </Link>
                    </Button>
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Más acciones para ${m.playerAName} contra ${m.playerBName}`}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem asChild>
                          <Link href={"/admin/tournaments/" + m.tournamentId}>
                            <Trophy />
                            Abrir torneo
                          </Link>
                        </DropdownMenuItem>
                        {m.stage !== "LEAGUE" && (
                          <DropdownMenuItem asChild>
                            <Link
                              href={
                                "/admin/tournaments/" + m.tournamentId + "/playoffs"
                              }
                            >
                              <GitFork />
                              Gestionar eliminatorias
                            </Link>
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/** Acciones de cabecera del detalle de un enfrentamiento de eliminatoria. */
export function MatchActions({
  id,
  players,
}: {
  id: string;
  players: Choice[];
}) {
  const [open, setOpen] = useState<"schedule" | "result" | null>(null);
  const close = (value: boolean) => !value && setOpen(null);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setOpen("schedule")}>
          <CalendarPlus aria-hidden="true" />
          Programar partida
        </Button>
        <Button variant="outline" onClick={() => setOpen("result")}>
          <ClipboardCheck aria-hidden="true" />
          Registrar partida ya jugada
        </Button>
      </div>
      <NewGameDialog
        open={open === "schedule"}
        onOpenChange={close}
        matchId={id}
        players={players}
      />
      {open === "result" && (
        <ResultSheet
          open
          onOpenChange={close}
          match={{ id, players }}
          canManage
        />
      )}
    </>
  );
}
