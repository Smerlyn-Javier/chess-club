import { config } from "dotenv";
import { writeFile } from "node:fs/promises";
import { parseHistoricalLeague } from "../src/modules/imports/historical-league";

config({ path: ".env.local", quiet: true });

async function main() {
  const apply = process.argv.includes("--apply");
  const reportIndex = process.argv.indexOf("--report");
  const reportPath =
    reportIndex === -1 ? undefined : process.argv[reportIndex + 1];
  const parsed = await parseHistoricalLeague("data/imports/Ajedrez Liga.xlsx");
  if (reportPath)
    await writeFile(reportPath, JSON.stringify(parsed.report, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
  console.log(
    JSON.stringify(
      {
        mode: apply ? "apply" : "preview",
        players: parsed.players.length,
        leagueGames: parsed.league.length,
        playoffGames: parsed.playoffs.reduce((n, s) => n + s.games.length, 0),
        pendingSeries: parsed.playoffs.filter((s) => !s.games.length).length,
        unmatchedCalendar: parsed.report.unmatchedCalendarRows.length,
        ratingsDiffer: parsed.report.reconciliation.filter(
          (row) => row.ratingExcel !== row.ratingCalculated,
        ).length,
      },
      null,
      2,
    ),
  );
  if (apply) {
    if (!process.env.DATABASE_URL)
      throw Error("DATABASE_URL es obligatoria para guardar el lote.");
    const { db } = await import("../src/lib/prisma");
    try {
      const { loadHistoricalLeague } =
        await import("../src/modules/imports/load-historical-league");
      console.log(JSON.stringify(await loadHistoricalLeague(parsed)));
    } finally {
      await db.$disconnect();
    }
  }
}
main().catch((error: Error & { code?: string }) => {
  console.error(
    error.code
      ? "No se pudo importar: " + error.code
      : error.message.split("\n")[0],
  );
  process.exitCode = 1;
});
