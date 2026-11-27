import { randomUUID } from "node:crypto";
import { db } from "../../lib/prisma";
import type { Prisma } from "../../generated/prisma/client";
import { currentClub, reject } from "../persistence/access";
import { slugify } from "../persistence/inputs";
import { normalize } from "./workbook";
import type { parseHistoricalLeague } from "./historical-league";

type League = Awaited<ReturnType<typeof parseHistoricalLeague>>;
const slug = "liga-octubre-diciembre-2026";
const localDay = (day: string) => new Date(day + "T00:00:00-04:00");

export async function loadHistoricalLeague(source: League) {
  return db.$transaction(
    async (tx) => {
      const club = await currentClub(tx);
      const clubId = club.id;
      await tx.$queryRaw`SELECT 1 FROM core.clubs WHERE id=${clubId}::uuid FOR UPDATE`;
      const prior = await tx.importJob.findUnique({
        where: { clubId_fileHash: { clubId, fileHash: source.fileHash } },
      });
      if (prior) return { id: prior.id, alreadyImported: true };
      if (
        await tx.tournament.findUnique({
          where: { clubId_slug: { clubId, slug } },
        })
      )
        reject(
          409,
          "Ya existe la liga de octubre a diciembre de 2026. Revisa el lote antes de combinar historiales.",
        );

      const ids = new Map<string, string>();
      const existing = await tx.player.findMany({
        where: { clubId },
        select: { id: true, name: true, slug: true },
      });
      const players: Prisma.PlayerCreateManyInput[] = [];
      for (const p of source.players) {
        const matches = existing.filter((row) => normalize(row.name) === p.key);
        if (matches.length > 1)
          reject(409, "Nombre ambiguo en el club: " + p.name);
        const playerSlug = slugify(p.name);
        if (!matches.length && existing.some((row) => row.slug === playerSlug))
          reject(
            409,
            "El identificador ya pertenece a otro jugador: " + p.name,
          );
        const id = matches[0]?.id ?? randomUUID();
        ids.set(p.key, id);
        if (!matches.length)
          players.push({
            id,
            clubId,
            slug: playerSlug,
            name: p.name,
            firstName: p.firstName,
            lastName: p.lastName,
            initialRating: p.initialRating,
          });
      }
      if (players.length) await tx.player.createMany({ data: players });
      const playerId = (key: string) => ids.get(key)!;

      const seasonName = "Octubre–diciembre 2026";
      const dates = {
        startsAt: localDay("2026-10-01"),
        endsAt: new Date("2026-12-31T23:59:59-04:00"),
      };
      const season = await tx.season.upsert({
        where: { clubId_name: { clubId, name: seasonName } },
        update: {},
        create: { clubId, name: seasonName, ...dates },
      });
      const tournament = await tx.tournament.create({
        data: {
          clubId,
          slug,
          name: "Liga Octubre–Diciembre 2026",
          seasonId: season.id,
          format: "LEAGUE_PLAYOFFS",
          status: "IN_PROGRESS",
          legs: 3,
          modality: "GENERAL",
          rated: false,
          public: false,
          ...dates,
          description:
            "Historial importado de Ajedrez Liga.xlsx. Final y tercer lugar pendientes. Rating histórico en revisión.",
          rules: { qualifiers: 4, thirdPlace: true },
        },
      });
      const base = { clubId, tournamentId: tournament.id };
      await tx.entry.createMany({
        data: source.players.map((p, index) => ({
          ...base,
          playerId: playerId(p.key),
          seed: index + 1,
        })),
      });

      const rounds: Prisma.RoundCreateManyInput[] = [];
      const matches: Prisma.MatchCreateManyInput[] = [];
      const games: Prisma.GameCreateManyInput[] = [];
      const references: Record<
        string,
        { sheet: string; row: number; column?: number }
      > = {};
      const days = new Map<string, { id: string; board: number }>();
      const completed = {
        ...base,
        status: "COMPLETED",
        rated: false,
        kFactor: 32,
      };
      for (const game of source.league) {
        let day = days.get(game.day);
        if (!day) {
          day = { id: randomUUID(), board: 0 };
          rounds.push({
            ...base,
            id: day.id,
            number: days.size + 1,
            stage: "LEAGUE",
          });
          days.set(game.day, day);
        }
        const matchId = randomUUID(),
          id = randomUUID(),
          whiteId = playerId(game.white),
          blackId = playerId(game.black);
        matches.push({
          ...base,
          id: matchId,
          roundId: day.id,
          board: ++day.board,
          playerA: whiteId,
          playerB: blackId,
          winnerId:
            game.outcome === "1-0"
              ? whiteId
              : game.outcome === "0-1"
                ? blackId
                : null,
        });
        games.push({
          ...completed,
          id,
          matchId,
          number: 1,
          whiteId,
          blackId,
          arbiterId: game.referee ? playerId(game.referee) : null,
          result: game.outcome,
          reason: game.reason,
          playedAt: localDay(game.day),
          scheduledAt: game.scheduled
            ? new Date(
                +localDay(game.scheduled.day) + game.scheduled.seconds * 1000,
              )
            : null,
        });
        references[id] = { sheet: "Historial de partidas", row: game.row };
      }
      const semifinals = randomUUID(),
        final = randomUUID(),
        third = randomUUID();
      rounds.push(
        { ...base, id: semifinals, number: 1, stage: "PLAYOFF" },
        { ...base, id: final, number: 2, stage: "PLAYOFF" },
        { ...base, id: third, number: 2, stage: "THIRD_PLACE" },
      );
      source.playoffs.forEach((series, index) => {
        const matchId = randomUUID();
        matches.push({
          ...base,
          id: matchId,
          roundId: index < 2 ? semifinals : index === 2 ? final : third,
          board: index === 1 ? 2 : 1,
          playerA: playerId(series.first),
          playerB: playerId(series.second),
          winnerId: series.winner ? playerId(series.winner) : null,
        });
        references[matchId] = { sheet: "Oct-Dic 2026", row: series.sourceRow };
        for (const game of series.games) {
          const id = randomUUID();
          games.push({
            ...completed,
            id,
            matchId,
            number: game.number,
            whiteId: playerId(game.white),
            blackId: playerId(game.black),
            result: game.outcome,
            reason: game.reason,
            playedAt: null,
          });
          references[id] = {
            sheet: "Oct-Dic 2026",
            row: series.sourceRow + 2,
            column: game.number + 1,
          };
        }
      });
      await tx.round.createMany({ data: rounds });
      await tx.match.createMany({ data: matches });
      await tx.game.createMany({ data: games });
      const report: Prisma.InputJsonValue = JSON.parse(
        JSON.stringify({
          ...source.report,
          references,
          tournamentId: tournament.id,
          attribution: "LOCAL_CLI",
          clubId,
        }),
      );
      // This trusted CLI has no end-user session. The report records the club actor.
      const job = await tx.importJob.create({
        data: {
          clubId,
          fileHash: source.fileHash,
          createdBy: clubId,
          status: "IMPORTED",
          report,
        },
      });
      return {
        id: job.id,
        tournamentId: tournament.id,
        alreadyImported: false,
        playersCreated: players.length,
        games: games.length,
        matches: matches.length,
        rounds: rounds.length,
      };
    },
    { timeout: 60000, maxWait: 10000 },
  );
}
