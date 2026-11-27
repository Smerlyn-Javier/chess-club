import { z } from "zod";
import { db } from "@/lib/prisma";
import { currentClub, authorize, reject } from "@/modules/persistence/access";
const settings = z
  .object({
    name: z.string().trim().min(1).max(160),
    timezone: z
      .string()
      .max(80)
      .refine((t) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: t });
          return true;
        } catch {
          return false;
        }
      }),
    kFactor: z.number().int().positive().max(128),
    initialRating: z.number().int().min(0).max(4000),
  })
  .strict();
const roles = z
  .object({
    userId: z.string().uuid(),
    roles: z
      .array(
        z.enum([
          "CLUB_ADMIN",
          "TOURNAMENT_MANAGER",
          "ARBITER",
          "PLAYER",
          "VIEWER",
        ]),
      )
      .min(1)
      .max(5)
      .refine((a) => new Set(a).size === a.length),
  })
  .strict();
export async function updateClub(
  actor: string,
  resource: "settings" | "members",
  body: unknown,
) {
  return db.$transaction(async (tx) => {
    const club = await currentClub(tx);
    await tx.$queryRaw`SELECT 1 FROM core.clubs WHERE id = ${club.id}::uuid FOR UPDATE`;
    await authorize(tx, club.id, actor);
    let entityId = club.id;
    if (resource === "settings")
      await tx.club.update({
        where: { id: club.id },
        data: settings.parse(body),
      });
    else {
      const input = roles.parse(body);
      if (input.userId === actor)
        reject(403, "Otro administrador debe modificar tus roles.");
      const member = await tx.clubMember.findUnique({
        where: { clubId_userId: { clubId: club.id, userId: input.userId } },
      });
      if (!member || !member.active) reject(404, "Miembro desconocido.");
      if (member.roles.includes("SUPER_ADMIN")) reject(403, "Rol protegido.");
      await tx.clubMember.update({
        where: { id: member.id },
        data: { roles: input.roles },
      });
      entityId = member.id;
    }
    await tx.audit.create({
      data: {
        clubId: club.id,
        userId: actor,
        action: "PATCH/" + resource,
        entityId,
        details:
          resource === "members" ? roles.parse(body) : settings.parse(body),
      },
    });
    return { updated: true };
  });
}
