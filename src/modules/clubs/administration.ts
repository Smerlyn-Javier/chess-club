import { z } from "zod";
import { createClient, type User } from "@supabase/supabase-js";
import { db } from "@/lib/prisma";
import { publicEnv } from "@/lib/supabase/env";
import { currentClub, authorize, reject } from "@/modules/persistence/access";

const invitation = z.object({
  email: z.email(),
  role: z.enum(["VIEWER", "TOURNAMENT_MANAGER"]),
});

function authAdmin(key: string) {
  return createClient(publicEnv().url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).auth.admin;
}

type MemberIdentity = Pick<User, "id" | "email" | "user_metadata">;

async function memberIdentities(actor: MemberIdentity, userIds: string[]) {
  const identities = new Map([[actor.id, actor]]);
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return identities;

  const admin = authAdmin(key);
  const otherIds = userIds.filter((id) => id !== actor.id);
  const batchSize = 5;
  for (let i = 0; i < otherIds.length; i += batchSize) {
    await Promise.all(
      otherIds.slice(i, i + batchSize).map(async (id) => {
        const { data, error } = await admin.getUserById(id);
        if (!error && data.user?.id === id) identities.set(id, data.user);
      }),
    );
  }
  return identities;
}

export async function listClubMembers(actor: MemberIdentity, page: number) {
  const club = await currentClub();
  await authorize(db, club.id, actor.id);
  const pageSize = 20;
  const rows = await db.clubMember.findMany({
    where: { clubId: club.id },
    select: { userId: true, roles: true, active: true, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize + 1,
  });
  const members = rows.slice(0, pageSize);
  const userIds = members.map((member) => member.userId);
  const [players, identities] = await Promise.all([
    db.player.findMany({
      where: { clubId: club.id, userId: { in: userIds } },
      select: { id: true, userId: true, name: true },
    }),
    memberIdentities(actor, userIds),
  ]);
  const playerByUserId = new Map(players.map((player) => [player.userId, player]));

  return {
    hasNext: rows.length > pageSize,
    members: members.map((member) => {
      const identity = identities.get(member.userId);
      const player = playerByUserId.get(member.userId);
      const metadata = identity?.user_metadata;
      const accountName = [metadata?.full_name, metadata?.name]
        .find((name): name is string => typeof name === "string" && Boolean(name.trim()))
        ?.trim();
      return {
        ...member,
        name: player?.name ?? accountName ?? null,
        email: identity?.email ?? null,
        playerId: player?.id ?? null,
      };
    }),
  };
}

export async function inviteClubMember(actor: string, body: unknown) {
  const { email, role } = invitation.parse(body);
  const club = await currentClub();
  const member = await authorize(db, club.id, actor);
  if (role === "TOURNAMENT_MANAGER" && !member.roles.includes("SUPER_ADMIN"))
    reject(403, "La invitación de directores requiere un superadministrador.");

  const key = process.env.SUPABASE_SECRET_KEY;
  const origin = z.url().safeParse(process.env.APP_ORIGIN);
  if (!key || !origin.success)
    reject(503, "Las invitaciones requieren configurar Supabase y el origen de la aplicación.");
  const { data, error } = await authAdmin(key).inviteUserByEmail(email, {
    redirectTo: new URL("/account/password", origin.data).href,
  });
  if (error || !data.user)
    reject(422, "Supabase no pudo enviar la invitación.");

  const invitedUserId = data.user.id;
  await db.$transaction(async (tx) => {
    await tx.clubMember.upsert({
      where: { clubId_userId: { clubId: club.id, userId: invitedUserId } },
      create: { clubId: club.id, userId: invitedUserId, roles: [role] },
      update: {},
    });
    await tx.audit.create({
      data: {
        clubId: club.id,
        userId: actor,
        action: "member.invited",
        entityId: invitedUserId,
        details: { role },
      },
    });
  });
}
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
