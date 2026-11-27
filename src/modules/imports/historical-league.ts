import ExcelJS from "exceljs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { ensure, score, type Result } from "../competition/types";
import { replayRatings } from "../ratings/elo";
import { validateResult } from "../games/workflow";
import { normalize } from "./workbook";

const sheets = {
  ranking: "Ranking",
  history: "Historial de partidas",
  calendar: "Calendario",
  playoffs: "Oct-Dic 2026",
  standings: "Liga de Octubre- Diciembre",
};

type SourceRow = { row: number; cells: Record<number, ExcelJS.CellValue> };

async function readSheets(file: string) {
  const bytes = await readFile(file);
  ensure(bytes.length <= 4 * 1024 * 1024, "El libro local supera 4 MiB");
  const workbook = new ExcelJS.stream.xlsx.WorkbookReader(
    Readable.from([bytes]),
    {
      worksheets: "emit",
      sharedStrings: "cache",
      styles: "cache",
      hyperlinks: "ignore",
    },
  );
  const originals: Record<string, SourceRow[]> = {};
  for await (const sheet of workbook) {
    const rows: SourceRow[] = [];
    for await (const row of sheet) {
      const cells: SourceRow["cells"] = {};
      row.eachCell((cell, column) => {
        const value = cell.value;
        if (value === "" || value === null || value === undefined) return;
        cells[column] =
          value &&
          typeof value === "object" &&
          ("formula" in value || "sharedFormula" in value)
            ? { ...value, result: cell.result ?? value.result }
            : value;
      });
      if (Object.keys(cells).length) rows.push({ row: row.number, cells });
      ensure(rows.length <= 5000, "Demasiadas filas con datos");
    }
    const name = "name" in sheet ? sheet.name : null;
    ensure(typeof name === "string", "Hoja sin nombre");
    originals[name] = rows;
  }
  for (const sheet of Object.values(sheets))
    ensure(originals[sheet], "Falta la hoja " + sheet);
  return {
    fileHash: createHash("sha256").update(bytes).digest("hex"),
    originals,
  };
}

function value(row: SourceRow, column: number) {
  const cell = row.cells[column];
  if (
    cell &&
    typeof cell === "object" &&
    ("formula" in cell || "sharedFormula" in cell)
  )
    return cell.result;
  return cell;
}

function text(row: SourceRow, column: number) {
  const item = value(row, column);
  return typeof item === "string" ? item.trim() : "";
}

function number(row: SourceRow, column: number) {
  const item = value(row, column);
  ensure(
    typeof item === "number" && Number.isFinite(item),
    "Número inválido en la fila " + row.row,
  );
  return item;
}

function date(row: SourceRow, column: number) {
  const item = value(row, column);
  const parsed =
    item instanceof Date
      ? item
      : new Date(Date.UTC(1899, 11, 30) + number(row, column) * 86400000);
  ensure(!Number.isNaN(+parsed), "Fecha inválida en la fila " + row.row);
  return parsed.toISOString().slice(0, 10);
}

function result(white: number, black: number): Result {
  ensure(
    [0, 0.5, 1].includes(white) && white + black === 1,
    "Resultado incompatible",
  );
  return white === 1 ? "1-0" : white === 0 ? "0-1" : "1/2-1/2";
}

const reasons: Record<string, string> = {
  "jaque mate": "CHECKMATE",
  rendicion: "RESIGNATION",
  "ganada por limite de tiempo": "TIME",
  "limite de tiempo": "TIME",
  "tablas por material insuficiente": "INSUFFICIENT_MATERIAL",
  "tablas (mi)": "INSUFFICIENT_MATERIAL",
  "tablas por repeticion": "THREEFOLD_REPETITION",
  "tablas (tr)": "THREEFOLD_REPETITION",
  "tablas por rey ahogado": "STALEMATE",
};

function termination(row: SourceRow, column: number, outcome: Result) {
  const reason = reasons[normalize(text(row, column))];
  ensure(reason, "Razón de finalización no reconocida en fila " + row.row);
  validateResult(outcome, reason);
  return reason;
}

export async function parseHistoricalLeague(file: string) {
  const { originals, fileHash } = await readSheets(file);
  ensure(
    text(originals[sheets.ranking][0], 1) === "Participante",
    "Encabezado de Ranking inválido",
  );
  ensure(
    text(originals[sheets.history][0], 2) === "Jugador de blancas",
    "Encabezado de Historial inválido",
  );
  ensure(
    text(originals[sheets.calendar][0], 3) === "Fecha de juego",
    "Encabezado de Calendario inválido",
  );
  const players = originals[sheets.ranking]
    .filter((row) => row.row >= 2 && row.row <= 8)
    .map((row) => {
      const name = text(row, 1);
      const [firstName, ...surnames] = name.split(/\s+/);
      const initialRating = number(row, 2);
      ensure(
        firstName && surnames.length && Number.isInteger(initialRating),
        "Jugador inválido en Ranking",
      );
      return {
        key: normalize(name),
        name,
        firstName,
        lastName: surnames.join(" "),
        initialRating,
        originalRating: number(row, 3),
      };
    });
  const ids = new Set(players.map((p) => p.key));
  ensure(ids.size === 7, "Se esperaban siete jugadores distintos del Ranking");
  const player = (row: SourceRow, column: number) => {
    const id = normalize(text(row, column));
    ensure(ids.has(id), "Jugador desconocido en la fila " + row.row);
    return id;
  };
  const arbiter = (row: SourceRow, column: number) => {
    const cell = normalize(text(row, column));
    return ["", "-", "n/a"].includes(cell) ? null : player(row, column);
  };
  const calendar = originals[sheets.calendar].slice(1).map((row) => {
    const white = player(row, 1),
      black = player(row, 2),
      day = date(row, 3);
    const hour = value(row, 4);
    const seconds =
      hour instanceof Date
        ? hour.getUTCHours() * 3600 +
          hour.getUTCMinutes() * 60 +
          hour.getUTCSeconds()
        : Math.round(number(row, 4) * 86400);
    ensure(seconds >= 0 && seconds < 86400, "Hora inválida en Calendario");
    return {
      row: row.row,
      white,
      black,
      day,
      seconds,
      arbiter: arbiter(row, 5),
    };
  });
  const matched = new Set<number>();
  const calendarIssues: {
    historyRow: number;
    calendarRow?: number;
    issue: string;
  }[] = [];
  const league = originals[sheets.history].slice(1).map((row) => {
    const white = player(row, 2),
      black = player(row, 3),
      day = date(row, 1),
      referee = arbiter(row, 11);
    ensure(
      white !== black && referee !== white && referee !== black,
      "Participantes o árbitro inválidos",
    );
    const candidates = calendar.filter(
      (c) =>
        c.white === white &&
        c.black === black &&
        c.day === day &&
        !matched.has(c.row),
    );
    const scheduled = candidates.length === 1 ? candidates[0] : null;
    if (!scheduled)
      calendarIssues.push({
        historyRow: row.row,
        issue: "Sin coincidencia única de fecha y colores",
      });
    else {
      matched.add(scheduled.row);
      if (scheduled.arbiter !== referee)
        calendarIssues.push({
          historyRow: row.row,
          calendarRow: scheduled.row,
          issue: "Árbitros distintos. Se conserva el árbitro del historial.",
        });
    }
    const outcome = result(number(row, 6), number(row, 7));
    return {
      row: row.row,
      white,
      black,
      day,
      referee,
      scheduled,
      outcome,
      reason: termination(row, 10, outcome),
      originalElo: {
        white: number(row, 4),
        black: number(row, 5),
        deltaWhite: number(row, 8),
        deltaBlack: number(row, 9),
      },
    };
  });
  const occurrences = new Map<string, number>();
  for (const game of league) {
    const key = [game.white, game.black].sort().join("|");
    occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
  }
  ensure(
    league.length === 63 &&
      occurrences.size === 21 &&
      [...occurrences.values()].every((count) => count === 3),
    "El historial no reproduce el formato de siete jugadores y tres vueltas",
  );
  const bracket = originals[sheets.playoffs];
  const playoffs = [5, 11, 18, 24].map((start, index) => {
    const at = (offset: number) => {
      const row = bracket.find((item) => item.row === start + offset);
      ensure(row, "Falta una fila de la serie " + (index + 1));
      return row;
    };
    const first = player(at(2), 1),
      second = player(at(3), 1);
    ensure(first !== second, "Participantes de serie iguales");
    const games = [];
    for (let column = 2; column <= 9; column++) {
      if (value(at(2), column) == null && value(at(3), column) == null)
        continue;
      const firstIsWhite = text(at(1), column) === "B";
      ensure(
        ["B", "N"].includes(text(at(1), column)),
        "Color desconocido en playoffs",
      );
      const a = number(at(2), column),
        b = number(at(3), column);
      const outcome = firstIsWhite ? result(a, b) : result(b, a);
      games.push({
        number: column - 1,
        white: firstIsWhite ? first : second,
        black: firstIsWhite ? second : first,
        outcome,
        reason: termination(at(4), column, outcome),
      });
    }
    const points = games.reduce(
      (sum, game) => sum + score(game.outcome, game.white === first),
      0,
    );
    ensure(
      points === number(at(2), 10) &&
        games.length - points === number(at(3), 10),
      "Puntaje de serie inconsistente",
    );
    return {
      sourceRow: start,
      first,
      second,
      games,
      winner:
        points * 2 === games.length
          ? null
          : points * 2 > games.length
            ? first
            : second,
    };
  });
  ensure(
    playoffs[0].games.length &&
      playoffs[1].games.length &&
      !playoffs[2].games.length &&
      !playoffs[3].games.length,
    "La estructura de playoffs difiere del libro validado",
  );
  const semifinalWinners = new Set(playoffs.slice(0, 2).map((s) => s.winner));
  ensure(
    semifinalWinners.has(playoffs[2].first) &&
      semifinalWinners.has(playoffs[2].second) &&
      !semifinalWinners.has(playoffs[3].first) &&
      !semifinalWinners.has(playoffs[3].second),
    "Cruces de final o tercer lugar inconsistentes",
  );
  const computed = replayRatings(
    league.map((g) => ({
      id: String(g.row).padStart(4, "0"),
      whiteId: g.white,
      blackId: g.black,
      result: g.outcome,
      playedAt: new Date(g.day),
      modality: "GENERAL",
      k: 32,
      affectsRating: true,
      administrative: false,
      confirmed: true,
    })),
    new Map(players.map((p) => [p.key, p.initialRating])),
  );
  const lastRating = new Map(computed.map((c) => [c.playerId, c.after]));
  const calculated = new Map(
    players.map((p) => [p.key, { wins: 0, draws: 0, losses: 0, points: 0 }]),
  );
  for (const game of league)
    for (const white of [true, false]) {
      const totals = calculated.get(white ? game.white : game.black)!;
      const points = score(game.outcome, white);
      if (points === 1) totals.wins++;
      else if (points === 0) totals.losses++;
      else totals.draws++;
      totals.points += points;
    }
  const reconciliation = players.map((p) => {
    const original = originals[sheets.standings].find(
      (row) => normalize(text(row, 1)) === p.key,
    );
    ensure(original, "La hoja de clasificación omite a " + p.name);
    const historical = {
      wins: number(original, 5),
      draws: number(original, 6),
      losses: number(original, 7),
      points: number(original, 8),
    };
    return {
      name: p.name,
      ratingExcel: p.originalRating,
      ratingCalculated: lastRating.get(p.key),
      sourceRow: original.row,
      historical,
      calculated: calculated.get(p.key),
    };
  });
  return {
    fileHash,
    players,
    league,
    playoffs,
    report: {
      source: "Ajedrez Liga.xlsx",
      mode: "historical-workbook",
      originals,
      calendarIssues,
      unmatchedCalendarRows: calendar
        .filter((row) => !matched.has(row.row))
        .map((row) => row.row),
      reconciliation,
      computedRatingHistory: computed,
      ratingResolution: "PENDING",
      notes: [
        "Se conserva la fecha local del historial con precisión de día. Solo se carga una hora como programación si coincide el calendario por fecha y colores.",
        "Las rondas de liga agrupan fechas de juego porque el historial no indica números de ronda. Las semifinales carecen de fecha.",
        "El rating histórico y el calculado con K=32 quedan en revisión. Las partidas importadas se excluyen temporalmente del rating interno.",
        "La modalidad histórica y el control de tiempo no figuran en las hojas mapeadas.",
      ],
    },
  };
}
