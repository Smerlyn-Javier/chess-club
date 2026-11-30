import { z } from "zod";
export const id = z.string().uuid();
const name = z.string().trim().min(1).max(160);
export function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(180);
export const playerFields = z
  .object({
    firstName: name,
    lastName: name,
    name: name.optional(),
    slug: slug.optional(),
    bio: z.string().max(4000).optional(),
    initialRating: z.number().int().min(0).max(4000).optional(),
    active: z.boolean().optional(),
  })
  .strict();
export const seasonFields = z
  .object({ name, startsAt: z.coerce.date(), endsAt: z.coerce.date() })
  .refine((s) => s.startsAt <= s.endsAt, "Intervalo inválido");
export const ids = z
  .array(id)
  .min(2)
  .max(128)
  .refine((a) => new Set(a).size === a.length, "Participante duplicado");
export const rules = z
  .object({
    timeMinutes: z.number().int().min(1).max(720).default(10),
    incrementSeconds: z.number().int().min(0).max(3600).default(0),
    venue: z.string().trim().max(250).default(""),
    forfeitPolicy: z.string().trim().max(2000).default(""),

    thirdPlace: z.boolean().default(false),
    alternativeSeeds: z.array(z.number().int().positive()).max(16).optional(),
    manualOrder: z.array(id).max(128).optional(),
    tieBreaks: z
      .array(
        z.enum([
          "HEAD_TO_HEAD",
          "WINS",
          "SONNEBORN_BERGER",
          "RATING",
          "MANUAL",
        ]),
      )
      .max(5)
      .refine((v) => new Set(v).size === v.length, "Desempate repetido")
      .default(["HEAD_TO_HEAD", "WINS", "SONNEBORN_BERGER"]),
    qualifiers: z
      .number()
      .int()
      .refine((x) => [2, 4, 8, 16].includes(x))
      .default(4),
    seriesGames: z.number().int().min(1).max(15).default(1),
    winPoints: z.number().min(0).multipleOf(0.5).default(1),
    drawPoints: z.number().min(0).multipleOf(0.5).default(0.5),
    lossPoints: z.number().min(0).multipleOf(0.5).default(0),
  })
  .strict();
const tournamentFormat = z.enum(["ROUND_ROBIN", "LEAGUE_PLAYOFFS", "SINGLE_ELIMINATION"]);
const tournamentModality = z.enum(["BULLET", "BLITZ", "RAPID", "CLASSICAL", "GENERAL"]);
const tournamentLegs = z.number().int().min(1).max(8);
const tournamentDescription = z.string().max(4000);

export const tournamentFields = z
  .object({
    name,
    slug: slug.optional(),
    description: tournamentDescription.default(""),
    seasonId: id.optional(),
    format: tournamentFormat,
    legs: tournamentLegs.default(1),
    public: z.boolean().default(false),
    modality: tournamentModality.default("RAPID"),
    rated: z.boolean().default(true),
    rules: rules.optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().optional(),
    playerIds: ids.optional(),
  })
  .strict()
  .refine(
    (t) => !t.startsAt || !t.endsAt || t.startsAt <= t.endsAt,
    "Intervalo inválido",
  );

export const tournamentUpdate = z.strictObject({
  name: name.optional(),
  description: tournamentDescription.optional(),
  public: z.boolean().optional(),
  status: z.string().optional(),
  seasonId: id.nullable().optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  format: tournamentFormat.optional(),
  legs: tournamentLegs.optional(),
  modality: tournamentModality.optional(),
  rated: z.boolean().optional(),
});
