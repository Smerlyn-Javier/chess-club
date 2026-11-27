import { expect, it } from "vitest";
import { validateNotation } from "../../src/modules/games/notation";
it("valida la secuencia, posición final y resultado declarado", () => {
  const game = "1. f3 e5 2. g4 Qh4# 0-1";
  const { moves, fen } = validateNotation(game, null, "0-1");
  expect(moves).toHaveLength(4);
  expect(validateNotation(game, fen, "0-1").fen).toBe(fen);
  expect(() => validateNotation(game, null, "1-0")).toThrow();
  expect(() => validateNotation("1. e5")).toThrow();
  expect(() => validateNotation(null, "8/8/8/8/8/8/8/8 w - - 0 1")).toThrow();
});
