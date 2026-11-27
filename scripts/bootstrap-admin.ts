import { z } from "zod";
import { db } from "../src/lib/prisma";
async function main() {
  const id = z.uuid().parse(process.argv[2]);
  const club = await db.club.findUniqueOrThrow({
    where: { slug: process.env.CLUB_SLUG || "caribe-media" },
  });
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM core.clubs WHERE id=${club.id}::uuid FOR UPDATE`;
    if (
      await tx.clubMember.findFirst({
        where: {
          clubId: club.id,
          active: true,
          roles: { hasSome: ["SUPER_ADMIN", "CLUB_ADMIN"] },
        },
      })
    )
      throw Error("El club ya tiene administración activa.");
    await tx.clubMember.upsert({
      where: { clubId_userId: { clubId: club.id, userId: id } },
      update: { active: true, roles: ["CLUB_ADMIN"] },
      create: { clubId: club.id, userId: id, roles: ["CLUB_ADMIN"] },
    });
    await tx.audit.create({
      data: {
        clubId: club.id,
        userId: id,
        entityId: id,
        action: "bootstrap.admin",
        details: {},
      },
    });
  });
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
