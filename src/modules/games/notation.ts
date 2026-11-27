import { Chess, validateFen } from "chess.js";
import { ensure, DomainError, type Result } from "../competition/types";

/** The optional FEN represents the final recorded position of the PGN. */
export function validateNotation(
  pgn?: string | null,
  fen?: string | null,
  result?: Result,
) {
  if (fen) {
    ensure(fen.length <= 120 && validateFen(fen).ok, "FEN inválido");
  }
  if (!pgn) return { fen: fen ?? null, moves: [] as string[] };
  ensure(Buffer.byteLength(pgn) <= 64 * 1024, "PGN superior a 64 KiB");
  const chess = new Chess();
  try {
    chess.loadPgn(pgn, { strict: true });
  } catch {
    throw new DomainError(
      "El PGN contiene una posición o un movimiento inválido",
    );
  }
  const moves = chess.history();
  ensure(moves.length > 0, "El PGN debe incluir al menos una jugada");
  const header = chess.getHeaders().Result;
  ensure(
    !result || !header || header === "*" || header === result,
    "El resultado del PGN difiere del resultado registrado",
  );
  ensure(
    !fen || new Chess(fen).fen() === chess.fen(),
    "El FEN difiere de la posición final del PGN",
  );
  return { fen: chess.fen(), moves };
}
