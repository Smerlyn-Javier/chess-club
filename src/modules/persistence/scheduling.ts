import type { Prisma } from "../../generated/prisma/client";
import { validateAppointment } from "../scheduling/schedules";
import { reject } from "./access";
import { rules } from "./inputs";

export async function assertScheduleAvailable(
  tx: Prisma.TransactionClient,
  game: {
    id?: string;
    clubId: string;
    tournamentId: string;
    whiteId: string;
    blackId: string;
    arbiterId?: string | null;
  },
  at: Date,
) {
  const { clubId, tournamentId, arbiterId } = game;
  const participants = [game.whiteId, game.blackId];
  const people = arbiterId ? [...participants, arbiterId] : participants;
  const durations = new Map(
    (
      await tx.tournament.findMany({
        where: { clubId, archivedAt: null },
        select: { id: true, rules: true },
      })
    ).map((t) => [t.id, rules.parse(t.rules).timeMinutes * 120000]),
  );
  const end = new Date(+at + (durations.get(tournamentId) ?? 1200000));
  const booked = await tx.game.findMany({
    where: {
      clubId,
      tournaments: { archivedAt: null },
      ...(game.id ? { id: { not: game.id } } : {}),
      scheduledAt: { gte: new Date(+at - 720 * 120000), lt: end },
      status: { notIn: ["CANCELLED", "POSTPONED"] },
      OR: [
        { whiteId: { in: people } },
        { blackId: { in: people } },
        { arbiterId: { in: people } },
      ],
    },
  });
  try {
    validateAppointment(
      { id: game.id ?? "", start: at, end, participants, arbiterId },
      booked.map((other) => ({
        id: other.id,
        start: other.scheduledAt!,
        end: new Date(
          +other.scheduledAt! + (durations.get(other.tournamentId) ?? 1200000),
        ),
        participants: [other.whiteId, other.blackId],
        arbiterId: other.arbiterId,
      })),
    );
  } catch {
    reject(409, "El horario se solapa con otra partida del jugador o árbitro.");
  }
}
