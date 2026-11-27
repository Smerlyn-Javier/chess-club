import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
const catalogs = {
  format: {
    ROUND_ROBIN: "Todos contra todos",
    LEAGUE_PLAYOFFS: "Liga con playoffs",
    SINGLE_ELIMINATION: "Eliminación directa",
  },
  modality: {
    GENERAL: "General",
    BULLET: "Bala",
    BLITZ: "Blitz",
    RAPID: "Rápido",
    CLASSICAL: "Clásico",
  },
  time_control: {
    "1+0": "1 min",
    "3+2": "3 min + 2 s",
    "10+0": "10 min",
    "15+10": "15 min + 10 s",
    "90+30": "90 min + 30 s",
  },
  termination: {
    CHECKMATE: "Jaque mate",
    RESIGNATION: "Rendición",
    TIME: "Tiempo",
    STALEMATE: "Ahogado",
    DRAW_AGREEMENT: "Acuerdo",
    THREEFOLD_REPETITION: "Triple repetición",
    FIFTY_MOVE_RULE: "50 movimientos",
    INSUFFICIENT_MATERIAL: "Material insuficiente",
    FORFEIT: "Incomparecencia",
    ARBITER_DECISION: "Decisión arbitral",
    OTHER: "Otra",
  },
  tiebreak: {
    HEAD_TO_HEAD: "Enfrentamiento directo",
    WINS: "Victorias",
    SONNEBORN_BERGER: "Sonneborn-Berger",
    BUCHHOLZ: "Buchholz",
    RATING: "Rating",
    MANUAL: "Resolución manual",
  },
};
const assigned = {
  SUPER_ADMIN: [
    "club.manage",
    "competition.manage",
    "game.referee",
    "club.read",
  ],
  CLUB_ADMIN: [
    "club.manage",
    "competition.manage",
    "game.referee",
    "club.read",
  ],
  TOURNAMENT_MANAGER: ["competition.manage", "game.referee", "club.read"],
  ARBITER: ["game.referee", "club.read"],
  PLAYER: ["club.read"],
  VIEWER: ["club.read"],
};
async function seed() {
  const { db } = await import("../src/lib/prisma");
  try {
    await db.$transaction(async (tx) => {
      await tx.club.upsert({
        where: { slug: "caribe-media" },
        create: { slug: "caribe-media", name: "Caribe Media Chess Club" },
        update: {},
      });
      for (const [role, permissions] of Object.entries(assigned)) {
        await tx.$executeRaw`INSERT INTO core.roles(code) VALUES (${role}) ON CONFLICT DO NOTHING`;
        for (const permission of permissions) {
          await tx.$executeRaw`INSERT INTO core.permissions(code) VALUES (${permission}) ON CONFLICT DO NOTHING`;
          await tx.$executeRaw`INSERT INTO core.role_permissions SELECT r.id,p.id FROM core.roles r CROSS JOIN core.permissions p WHERE r.code=${role} AND p.code=${permission} ON CONFLICT DO NOTHING`;
        }
      }
      for (const [category, entries] of Object.entries(catalogs))
        for (const [code, label] of Object.entries(entries)) {
          await tx.$executeRaw`INSERT INTO core.catalog_values(category,code,label) VALUES (${category},${code},${label}) ON CONFLICT(category,code) DO UPDATE SET label=excluded.label`;
        }
    });
  } finally {
    await db.$disconnect();
  }
}
seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
