import { db } from "@/lib/prisma";
import { table } from "../persistence/competition";
/** Season standings sum league points awarded under each tournament's own rules. */
export async function seasonStandings(
  clubId: string,
  seasonId: string,
  admin: boolean,
) {
  const tournaments = await db.tournament.findMany({
    where: {
      clubId,
      seasonId,
      archivedAt: null,
      ...(admin ? {} : { public: true }),
      format: { in: ["LEAGUE_PLAYOFFS", "ROUND_ROBIN"] },
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
  });
  const players = new Map<
    string,
    {
      playerId: string;
      name: string;
      rating: number;
      points: number;
      played: number;
      wins: number;
      draws: number;
      losses: number;
    }
  >();
  for (const tournament of tournaments) {
    for (const row of await table(db, tournament)) {
      const total = players.get(row.playerId) ?? {
        playerId: row.playerId,
        name: row.name,
        rating: row.rating,
        points: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      };
      for (const key of [
        "points",
        "played",
        "wins",
        "draws",
        "losses",
      ] as const)
        total[key] += row[key];
      players.set(row.playerId, total);
    }
  }
  const rows = [...players.values()].sort(
    (a, b) => b.points - a.points || a.name.localeCompare(b.name, "es"),
  );
  return rows.map((row) => ({
    ...row,
    position: rows.findIndex((r) => r.points === row.points) + 1,
    tied: rows.filter((r) => r.points === row.points).length > 1,
    performance: row.played ? (row.wins + row.draws / 2) / row.played : 0,
  }));
}
