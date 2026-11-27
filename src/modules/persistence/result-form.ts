import { z } from "zod";
import { validateResult } from "../games/workflow";
import { validateNotation } from "../games/notation";

export const resultFields = z.object({
  result: z.enum(["1-0", "0-1", "1/2-1/2"]),
  reason: z.string(),
  playedAt: z.coerce.date().nullable(),
  pgn: z.string().max(65536).nullable().optional(),
  fen: z.string().max(120).nullable().optional(),
});

export function verifyGameResult(data: z.infer<typeof resultFields>) {
  validateResult(data.result, data.reason);
  validateNotation(data.pgn, data.fen, data.result);
}
