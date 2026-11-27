import { describe, it, expect } from "vitest";
import {
  roundRobin,
  seedBracket,
  seriesWinner,
  qualify,
  standings,
  score,
  eloChange,
  replayRatings,
  expectedScore,
  validateResult,
  validateTransition,
  playerStatistics,
  headToHead,
} from "../../src/modules/competition";
const ids = Array.from({ length: 7 }, (_, i) => String(i + 1));
const played = {
  id: "g1",
  whiteId: "a",
  blackId: "b",
  result: "1-0" as const,
  playedAt: new Date("2026-10-01T01:00:00Z"),
  modality: "BLITZ" as const,
  k: 32,
  confirmed: true,
  administrative: false,
  affectsRating: true,
  termination: "RESIGNATION",
};
describe("Circle Method", () => {
  it("siete participantes y tres vueltas", () => {
    const rounds = roundRobin(ids, 3),
      games = rounds.flatMap((r) => r.games);
    expect(rounds).toHaveLength(21);
    expect(games).toHaveLength(63);
    for (const id of ids) {
      expect(games.filter((g) => g.whiteId === id)).toHaveLength(9);
      expect(games.filter((g) => g.blackId === id)).toHaveLength(9);
      expect(rounds.filter((r) => r.bye === id)).toHaveLength(3);
    }
    expect(roundRobin(ids, 3)).toEqual(rounds);
  });
  it.each(Array.from({ length: 15 }, (_, i) => i + 2))(
    "cubre las parejas y equilibra los colores con %i jugadores",
    (n) => {
      const entries = Array.from({ length: n }, (_, i) => String(i)),
        rounds = roundRobin(entries, 2);
      const first = rounds.filter((r) => r.lap === 1).flatMap((r) => r.games);
      expect(
        new Set(first.map((g) => [g.whiteId, g.blackId].sort().join("/"))).size,
      ).toBe((n * (n - 1)) / 2);
      for (const id of entries)
        expect(
          Math.abs(
            first.filter((g) => g.whiteId === id).length -
              first.filter((g) => g.blackId === id).length,
          ),
        ).toBeLessThanOrEqual(1);
      for (const r of rounds)
        expect(
          new Set(r.games.flatMap((g) => [g.whiteId, g.blackId])).size,
        ).toBe(r.games.length * 2);
      expect(rounds.filter((r) => r.lap === 2).flatMap((r) => r.games)).toEqual(
        first.map((g) => ({ whiteId: g.blackId, blackId: g.whiteId })),
      );
    },
  );
});
describe("ELO interno", () => {
  it("redondea los medios alejándolos del cero y conserva puntos", () => {
    expect(expectedScore(1000, 1000)).toBe(0.5);
    expect(expectedScore(1400, 1000)).toBeCloseTo(10 / 11);
    expect(eloChange(1000, 1000, 1, 33)).toBe(17);
    expect(eloChange(1000, 1000, 0, 33)).toBe(-17);
    expect(eloChange(1000, 1000, 0.5)).toBe(0);
  });
  it("reprocesa ambas partes del historial en orden cronológico", () => {
    const later = { ...played, id: "g2", playedAt: new Date("2026-11-03") };
    const history = replayRatings([later, played], new Map());
    expect(history).toHaveLength(8);
    expect(history[4]).toMatchObject({
      before: 1016,
      opponentRating: 984,
      gameId: "g2",
    });
    const revised = replayRatings(
      [{ ...played, result: "0-1" }, later],
      new Map(),
    );
    expect(revised[4].before).toBe(984);
    expect(replayRatings([later, played], new Map())).toEqual(history);
    expect(
      replayRatings([{ ...played, modality: "GENERAL" }], new Map()),
    ).toHaveLength(2);
    expect(
      replayRatings(
        [
          { ...played, administrative: true },
          { ...later, confirmed: false },
        ],
        new Map(),
      ),
    ).toEqual([]);
  });
});
describe("clasificación y series", () => {
  const p = ["a", "b", "c"].map((id) => ({ id, rating: 1000 }));
  it("resuelve por duelo directo y conserva empates pendientes", () => {
    const games = [
      played,
      { ...played, whiteId: "b", blackId: "c" },
      { ...played, whiteId: "c", blackId: "a" },
    ];
    const rows = standings(p, games);
    expect(rows.map((r) => r.position)).toEqual([1, 1, 1]);
    expect(() => qualify(rows, 2)).toThrow();
    expect(
      standings(p, games, {
        tieBreaks: ["MANUAL"],
        manualOrder: ["b", "c", "a"],
      }).map((r) => r.playerId),
    ).toEqual(["b", "c", "a"]);
    expect(() => standings(p, [], { tieBreaks: ["RATING"] })).toThrow();
    expect(() => standings(p, [], { tieBreaks: ["BUCHHOLZ"] })).toThrow();
    const tied = standings(
      p,
      [played, { ...played, whiteId: "b", blackId: "c" }],
      { tieBreaks: ["HEAD_TO_HEAD"] },
    );
    expect(tied[0]).toMatchObject({ playerId: "a", position: 1, tied: false });
  });
  it("siembra y espera series completas, clinch o desempate", () => {
    expect(seedBracket(["a", "b", "c", "d"])).toEqual([
      ["a", "d"],
      ["b", "c"],
    ]);
    expect(seriesWinner(["a", "b"], [played, played], 3)).toBe("a");
    expect(seriesWinner(["a", "b"], [played, played], 3, false)).toBeNull();
    expect(
      seriesWinner(["a", "b"], [played, { ...played, confirmed: false }], 2),
    ).toBeNull();
    expect(
      seriesWinner(["a", "b"], [played, { ...played, result: "0-1" }], 2),
    ).toBeNull();
  });
});
it("protege el flujo y valida resultados", () => {
  validateTransition("game", "RESULT_SUBMITTED", "RESULT_CONFIRMED");
  expect(() => validateTransition("game", "COMPLETED", "SCHEDULED")).toThrow();
  expect(() =>
    validateTransition("tournament", "DRAFT", "COMPLETED"),
  ).toThrow();
  expect(() => validateResult("1-0", "STALEMATE")).toThrow();
  expect(() => validateResult("1/2-1/2", "RESIGNATION")).toThrow();
  validateResult("1/2-1/2", "TIME");
  expect(score("0-1", false)).toBe(1);
});
it("calcula estadísticas por color y mes local excluyendo incomparecencias", () => {
  const all = [
    played,
    { ...played, administrative: true },
    { ...played, confirmed: false },
  ];
  const stats = playerStatistics("a", all);
  expect(stats.total).toBe(1);
  expect(stats.monthly["2026-09"].wins).toBe(1);
  expect(stats.white.scorePercentage).toBe(100);
  expect(stats.bestWinStreak).toBe(1);
  const h = headToHead(
    { id: "b", rating: 1000 },
    { id: "a", rating: 1000 },
    all,
  );
  expect(h.performance.losses).toBe(1);
  expect(h.last?.id).toBe("g1");
});

it("asigna el descanso a la primera cabeza de serie de una eliminación con siete entradas", async () => {
  const { tournamentStrategies } =
    await import("../../src/modules/tournaments/format");
  const first = tournamentStrategies.SINGLE_ELIMINATION.preview(ids, 1);
  expect(first.filter((pair) => pair.bye).map((pair) => pair.bye)).toEqual([
    "1",
  ]);
  expect(first.flatMap((pair) => pair.games)).toHaveLength(3);
});

it("previene reservas en conflicto y exporta texto iCalendar UTF-8 plegado", async () => {
  const { validateAppointment, iCalendar } =
    await import("../../src/modules/scheduling/schedules");
  const event = {
    id: "e",
    start: new Date("2026-10-01T12:00Z"),
    end: new Date("2026-10-01T13:00Z"),
    participants: ["a", "b"],
    arbiterId: "c",
  };
  expect(() =>
    validateAppointment(
      { ...event, id: "f", participants: ["d", "c"], arbiterId: null },
      [event],
    ),
  ).toThrow();
  expect(() => validateAppointment({ ...event, arbiterId: "a" }, [])).toThrow();
  validateAppointment(
    { ...event, id: "f", start: event.end, end: new Date("2026-10-01T14:00Z") },
    [event],
  );
  const text = iCalendar(
    [{ ...event, title: "Peón, " + "Ñ".repeat(80) + "\nFIN" }],
    event.start,
  );
  expect(text).toContain("SUMMARY:Peón\\, ");
  expect(
    text.split("\r\n").every((line) => Buffer.byteLength(line) <= 75),
  ).toBe(true);
});
