import { db } from "../../lib/prisma";
import type { Prisma } from "../../generated/prisma/client";

export class ServiceError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export function reject(status: number, message: string): never {
  throw new ServiceError(status, message);
}
export const clubSlug = () => process.env.CLUB_SLUG || "caribe-media";
export async function currentClub(tx: Prisma.TransactionClient = db) {
  return (
    (await tx.club.findUnique({ where: { slug: clubSlug() } })) ??
    reject(503, "Club sin configurar")
  );
}
export async function authorize(
  tx: Prisma.TransactionClient,
  clubId: string,
  userId: string,
  roles: string[] = [],
) {
  const member = await tx.clubMember.findUnique({
    where: { clubId_userId: { clubId, userId } },
  });
  if (
    !member?.active ||
    !member.roles.some((r) =>
      ["CLUB_ADMIN", "SUPER_ADMIN", ...roles].includes(r),
    )
  )
    reject(403, "Permiso insuficiente");
  return member;
}
export async function requireAdmin(userId: string) {
  const club = await currentClub();
  return authorize(db, club.id, userId, ["TOURNAMENT_MANAGER", "ARBITER"]);
}
