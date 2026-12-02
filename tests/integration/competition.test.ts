import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "../../src/lib/prisma";
import { inviteClubMember, listClubMembers } from "../../src/modules/clubs/administration";
import {
  readResource,
  writeResource,
} from "../../src/modules/persistence/service";

const inviteUserByEmail = vi.hoisted(() => vi.fn());
const getUserById = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { admin: { inviteUserByEmail, getUserById } } }),
}));

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Competición en PostgreSQL",
  () => {
    const user = randomUUID(),
      slug = "test-" + randomUUID();
    const oldSlug = process.env.CLUB_SLUG;
    const q = new URLSearchParams();
    const post = (p: string, input: unknown = {}) =>
      writeResource("POST", p.split("/"), input, user);
    beforeAll(async () => {
      if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL)
        throw Error("DATABASE_URL debe coincidir con TEST_DATABASE_URL");
      process.env.CLUB_SLUG = slug;
      const club = await db.club.create({
        data: { name: "Club de prueba", slug },
      });
      await db.clubMember.create({
        data: { clubId: club.id, userId: user, roles: ["SUPER_ADMIN"] },
      });
    });
    afterAll(async () => {
      if (oldSlug === undefined) delete process.env.CLUB_SLUG;
      else process.env.CLUB_SLUG = oldSlug;
      await db.$disconnect();
    });
    it("invita a un director de torneo desde una cuenta de superadministración", async () => {
      const club = await db.club.findUniqueOrThrow({ where: { slug } });
      const clubAdmin = randomUUID();
      const managerUser = randomUUID();
      await db.clubMember.create({
        data: { clubId: club.id, userId: clubAdmin, roles: ["CLUB_ADMIN"] },
      });
      const input = { email: "director@example.test", role: "TOURNAMENT_MANAGER" };
      await expect(inviteClubMember(clubAdmin, input)).rejects.toMatchObject({ status: 403 });
      expect(inviteUserByEmail).not.toHaveBeenCalled();
      vi.stubEnv("SUPABASE_SECRET_KEY", "local-test-key");
      vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "local-test-public-key");
      inviteUserByEmail.mockResolvedValue({ data: { user: { id: managerUser } }, error: null });
      try {
        await inviteClubMember(user, input);
        expect(inviteUserByEmail).toHaveBeenCalledWith(input.email, {
          redirectTo: "http://localhost:3000/account/password",
        });
        expect(await db.clubMember.findUniqueOrThrow({
          where: { clubId_userId: { clubId: club.id, userId: managerUser } },
        })).toMatchObject({ roles: ["TOURNAMENT_MANAGER"] });
      } finally {
        vi.unstubAllEnvs();
      }
    });
    it("consulta las identidades de los miembros autorizados del club", async () => {
      const club = await db.club.findUniqueOrThrow({ where: { slug } });
      const memberId = randomUUID();
      const outsideId = randomUUID();
      const outsideClub = await db.club.create({
        data: { name: "Otro club", slug: "test-" + randomUUID() },
      });
      await db.clubMember.createMany({
        data: [
          { clubId: club.id, userId: memberId, roles: ["VIEWER"] },
          { clubId: outsideClub.id, userId: outsideId, roles: ["CLUB_ADMIN"] },
        ],
      });
      const actor = { id: user, email: "admin@example.test", user_metadata: {} };
      vi.stubEnv("SUPABASE_SECRET_KEY", "local-test-key");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "local-test-public-key");
      getUserById.mockImplementation(async (id: string) =>
        id === memberId
          ? { data: { user: { id, email: "miembro@example.test", user_metadata: { full_name: "Miembro de prueba" } } }, error: null }
          : { data: { user: null }, error: { message: "No disponible" } },
      );
      try {
        await expect(listClubMembers({ ...actor, id: memberId }, 1)).rejects.toMatchObject({ status: 403 });
        expect(getUserById).not.toHaveBeenCalled();
        const { members } = await listClubMembers(actor, 1);
        expect(members).toEqual(expect.arrayContaining([
          expect.objectContaining({ userId: user, email: "admin@example.test" }),
          expect.objectContaining({
            userId: memberId,
            email: "miembro@example.test",
            name: "Miembro de prueba",
          }),
        ]));
        expect(members.some((member) => member.userId === outsideId)).toBe(false);
        expect(getUserById).not.toHaveBeenCalledWith(outsideId);
        vi.stubEnv("SUPABASE_SECRET_KEY", "");
        const fallback = await listClubMembers(actor, 1);
        expect(fallback.members.find((member) => member.userId === memberId)?.email).toBeNull();
      } finally {
        vi.unstubAllEnvs();
        getUserById.mockReset();
      }
    });
    it("registra, inscribe, genera, confirma una sola vez y recalcula una corrección histórica", async () => {
      const club = await db.club.findUniqueOrThrow({ where: { slug } });
      const managerUser = randomUUID();
      await db.clubMember.create({
        data: { clubId: club.id, userId: managerUser, roles: ["TOURNAMENT_MANAGER"] },
      });
      const players = [];
      for (let i = 0; i < 7; i++)
        players.push(
          await post("players", { firstName: "Prueba", lastName: String(i) }),
        );
      const playerIds = players.map((p) => (p as { id: string }).id);
      const season = (await post("seasons", {
        name: "Temporada",
        startsAt: "2026-01-01",
        endsAt: "2026-12-31",
      })) as { id: string };
      const manage = (path: string, input: unknown = {}) =>
        writeResource("POST", path.split("/"), input, managerUser);
      const t = (await manage("tournaments", {
        name: "Liga",
        format: "ROUND_ROBIN",
        seasonId: season.id,
        public: true,
        legs: 3,
        playerIds,
      })) as { id: string };
      const path = "tournaments/" + t.id;
      await post(path + "/pairings", { preview: true });
      expect(await db.game.count({ where: { tournamentId: t.id } })).toBe(0);
      await manage(path + "/pairings");
      await post(path + "/pairings");
      const upcoming = new URLSearchParams({ tournamentId: t.id, upcoming: "1" });
      expect(await readResource(["matches"], upcoming)).toEqual(
        expect.arrayContaining([expect.objectContaining({ scheduledAt: null, round: 1 })]),
      );
      const games = await db.game.findMany({ where: { tournamentId: t.id } });
      expect(games.length).toBe(63);
      expect(await db.round.count({ where: { tournamentId: t.id } })).toBe(21);
      for (const id of playerIds)
        expect(
          games.filter((g) => g.whiteId === id || g.blackId === id),
        ).toHaveLength(18);
      const [first, second] = games,
        endpoint = "games/" + first.id;
      const refereeUser = randomUUID();
      const referee = (await post("players", {
        firstName: "Árbitro",
        lastName: "Local",
      })) as { id: string };
      expect(
        await readResource(["arbiters"], new URLSearchParams({ admin: "1" }), managerUser),
      ).toContainEqual(expect.objectContaining({ id: referee.id }));
      await expect(
        writeResource("PATCH", endpoint.split("/"), { arbiterId: referee.id }, managerUser),
      ).resolves.toMatchObject({ arbiterId: referee.id });
      await expect(
        writeResource("PATCH", endpoint.split("/"), { arbiterId: first.whiteId }, managerUser),
      ).rejects.toMatchObject({ status: 422 });
      await db.clubMember.create({
        data: { clubId: club.id, userId: refereeUser, roles: ["ARBITER"] },
      });
      await writeResource(
        "PATCH",
        ["players", referee.id],
        { userId: refereeUser },
        user,
      );
      const clash = games.find(
        (g) =>
          g.id !== first.id && [g.whiteId, g.blackId].includes(first.whiteId),
      )!;
      await writeResource(
        "PATCH",
        endpoint.split("/"),
        { scheduledAt: "2026-06-12T12:00:00Z", arbiterId: referee.id },
        user,
      );
      await expect(
        writeResource(
          "PATCH",
          ["games", clash.id],
          { scheduledAt: "2026-06-12T12:05:00Z" },
          user,
        ),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        writeResource(
          "POST",
          ["games", clash.id, "results"],
          { result: "1-0", reason: "RESIGNATION", playedAt: "2026-06-12" },
          refereeUser,
        ),
      ).rejects.toMatchObject({ status: 403 });
      expect(await readResource(["players", referee.id])).not.toHaveProperty(
        "userId",
      );

      await manage(endpoint + "/results", {
        result: "1-0",
        reason: "RESIGNATION",
        playedAt: "2026-06-12",
      });
      await Promise.all([
        manage(endpoint + "/confirm"),
        post(endpoint + "/confirm"),
      ]);
      await post("games/" + second.id + "/results", {
        result: "0-1",
        reason: "RESIGNATION",
        playedAt: "2026-06-13",
      });
      await post("games/" + second.id + "/confirm");
      expect(
        await db.ratingHistory.count({ where: { gameId: first.id } }),
      ).toBe(4);
      await writeResource("POST", [...endpoint.split("/"), "revisions"], {
        result: "0-1",
        reason: "RESIGNATION",
        playedAt: "2026-06-12",
        revisionReason: "Acta corregida",
      }, managerUser);
      expect(
        (
          await db.ratingHistory.findFirstOrThrow({
            where: {
              gameId: first.id,
              playerId: first.whiteId,
              pool: "GENERAL",
            },
          })
        ).after,
      ).toBe(984);
      expect(await db.revision.count({ where: { gameId: first.id } })).toBe(1);
      const standings = (await readResource(
        [...path.split("/"), "standings"],
        q,
      )) as { points: number }[];
      expect(standings.reduce((s, r) => s + r.points, 0)).toBe(2);
      await expect(
        writeResource(
          "POST",
          ["players"],
          { firstName: "X", lastName: "Y" },
          randomUUID(),
        ),
      ).rejects.toMatchObject({ status: 403 });
      const foreign = await db.club.create({
        data: { name: "Club de prueba", slug: "test-" + randomUUID() },
      });
      const p = await db.player.create({
        data: {
          clubId: foreign.id,
          firstName: "Otro",
          lastName: "Club",
          name: "Otro",
          slug: "otro",
        },
      });
      await expect(readResource(["players", p.id], q)).rejects.toMatchObject({
        status: 404,
      });
      await expect(
        post("tournaments", {
          name: "Cruce",
          format: "ROUND_ROBIN",
          playerIds: [playerIds[0], p.id],
        }),
      ).rejects.toMatchObject({ status: 422 });
    }, 60000);
    it("edita y archiva un torneo sin borrar sus resultados", async () => {
      const playerIds = [];
      for (const firstName of ["Editar Uno", "Editar Dos"]) {
        const player = (await post("players", { firstName, lastName: "Prueba" })) as { id: string };
        playerIds.push(player.id);
      }
      const tournament = (await post("tournaments", {
        name: "Copa para editar",
        format: "ROUND_ROBIN",
        public: true,
        playerIds,
      })) as { id: string; slug: string };
      const path = ["tournaments", tournament.id];
      await expect(writeResource("PATCH", path, {
        name: "Copa editada",
        startsAt: "2026-12-01T00:00:00-04:00",
        endsAt: "2026-12-15T23:59:59-04:00",
        modality: "BLITZ",
      }, user)).resolves.toMatchObject({ name: "Copa editada", slug: tournament.slug, modality: "BLITZ" });
      await expect(writeResource("PATCH", path, { endsAt: "2026-11-01" }, user))
        .rejects.toMatchObject({ status: 422 });
      await writeResource("POST", [...path, "pairings"], {}, user);
      await expect(writeResource("PATCH", path, { modality: "RAPID" }, user))
        .rejects.toMatchObject({ status: 409 });
      const game = await db.game.findFirstOrThrow({ where: { tournamentId: tournament.id } });
      await post("games/" + game.id + "/results", {
        result: "1-0", reason: "RESIGNATION", playedAt: "2026-12-01", confirm: true,
      });
      await expect(writeResource("DELETE", path, {}, randomUUID()))
        .rejects.toMatchObject({ status: 403 });
      const managerId = randomUUID();
      await db.clubMember.create({
        data: { clubId: game.clubId, userId: managerId, roles: ["TOURNAMENT_MANAGER"] },
      });
      await expect(writeResource("PATCH", path, { name: "Copa corregida" }, managerId))
        .resolves.toMatchObject({ name: "Copa corregida" });
      await expect(writeResource("DELETE", path, {}, managerId))
        .rejects.toMatchObject({ status: 403 });
      await writeResource("DELETE", path, {}, user);
      await writeResource("DELETE", path, {}, user);
      await expect(readResource(["tournaments", tournament.slug]))
        .rejects.toMatchObject({ status: 404 });
      await expect(readResource(path, new URLSearchParams({ admin: "1" }), user))
        .rejects.toMatchObject({ status: 404 });
      expect(await readResource(["tournaments"], new URLSearchParams({ admin: "1" }), user))
        .not.toContainEqual(expect.objectContaining({ id: tournament.id }));
      await expect(readResource(["games", game.id])).rejects.toMatchObject({ status: 404 });
      await expect(writeResource("PATCH", path, { public: true }, user))
        .rejects.toMatchObject({ status: 404 });
      await expect(writeResource("DELETE", ["games", game.id, "results"], {
        revisionReason: "Registro archivado",
      }, user)).rejects.toMatchObject({ status: 404 });
      await expect(db.game.findUniqueOrThrow({ where: { id: game.id } }))
        .resolves.toMatchObject({ result: "1-0", status: "COMPLETED" });
      expect(await db.ratingHistory.count({ where: { gameId: game.id } })).toBe(4);
    });
    it("avanza una eliminatoria, resuelve una serie empatada y publica el campeón", async () => {
      const ids = await Promise.all(
        ["Ágata", "Berta", "Celia", "Dalia"].map(
          async (name) =>
            (
              (await post("players", {
                firstName: name,
                lastName: "Copa",
              })) as { id: string }
            ).id,
        ),
      );
      const t = (await post("tournaments", {
        name: "Copa",
        format: "SINGLE_ELIMINATION",
        public: true,
        playerIds: ids,
        rules: { thirdPlace: true },
      })) as { id: string };
      const path = "tournaments/" + t.id;
      await post(path + "/pairings");
      await expect(post(path + "/playoffs")).rejects.toMatchObject({
        status: 409,
      });
      const all = () =>
        db.game.findMany({
          where: { tournamentId: t.id },
          orderBy: { createdAt: "asc" },
        });
      const finish = async (id: string, result = "1-0") => {
        await post("games/" + id + "/results", {
          result,
          reason: result === "1/2-1/2" ? "DRAW_AGREEMENT" : "RESIGNATION",
          playedAt: "2026-06-12T13:00:00Z",
        });
        await post("games/" + id + "/confirm");
      };
      const [a, b] = await all();
      await finish(a.id, "1/2-1/2");
      await finish(b.id);
      const extra = (await post("games/" + a.id + "/tiebreak")) as {
        id: string;
      };
      await finish(extra.id, "0-1");
      await post(path + "/playoffs");
      const finals = (await all()).filter((g) => g.status === "SCHEDULED");
      expect(finals).toHaveLength(2);
      for (const game of finals) await finish(game.id);
      await post(path + "/playoffs");
      expect(await readResource(path.split("/"))).toMatchObject({
        championId: ids[0],
        status: "COMPLETED",
      });
      expect(
        await readResource(
          ["search"],
          new URLSearchParams({ q: "agata", category: "player" }),
        ),
      ).toEqual([expect.objectContaining({ name: "Ágata Copa" })]);
    }, 60000);
    it("muestra próximos encuentros y permite cargar, editar y retirar resultados manuales", async () => {
      const players = await Promise.all(
        ["Manual Uno", "Manual Dos"].map(
          async (firstName) =>
            (await post("players", { firstName, lastName: "Prueba" })) as {
              id: string;
            },
        ),
      );
      const t = (await post("tournaments", {
        name: "Prueba manual",
        format: "SINGLE_ELIMINATION",
        public: true,
        playerIds: players.map((p) => p.id),
      })) as { id: string; clubId: string };
      await post("tournaments/" + t.id + "/pairings");
      const base = { clubId: t.clubId, tournamentId: t.id };
      const scheduled = await db.game.findFirstOrThrow({ where: base });
      const upcoming = () =>
        readResource(
          ["calendar"],
          new URLSearchParams({
            upcoming: "1",
            tournamentId: t.id,
            limit: "1",
          }),
        );
      expect(await upcoming()).toEqual([]);
      const future = new Date(Date.now() + 86400000).toISOString();
      await writeResource("PATCH", ["games", scheduled.id], { status: "POSTPONED" }, user);
      await expect(writeResource(
        "PATCH",
        ["games", scheduled.id],
        { scheduledAt: future },
        user,
      )).resolves.toMatchObject({ status: "SCHEDULED" });
      expect(await upcoming()).toEqual([
        expect.objectContaining({ id: scheduled.id }),
      ]);
      await expect(
        post("matches/" + scheduled.matchId + "/games", {
          whiteId: scheduled.whiteId,
          result: "1-0",
          reason: "CHECKMATE",
          playedAt: "2026-11-27T15:00:00Z",
        }),
      ).rejects.toMatchObject({ status: 409 });
      await writeResource(
        "DELETE",
        ["games", scheduled.id],
        { revisionReason: "Partida duplicada" },
        user,
      );
      expect(await upcoming()).toEqual([]);
      expect(
        await readResource(
          ["matches"],
          new URLSearchParams({ upcoming: "1", tournamentId: t.id }),
        ),
      ).toEqual([expect.objectContaining({ id: scheduled.matchId, scheduledAt: null })]);
      const planned = (await post("matches/" + scheduled.matchId + "/games", {
        whiteId: scheduled.whiteId,
        scheduledAt: future,
      })) as { id: string; status: string };
      expect(planned.status).toBe("SCHEDULED");
      expect(await upcoming()).toEqual([
        expect.objectContaining({ id: planned.id }),
      ]);
      await writeResource(
        "DELETE",
        ["games", planned.id],
        { revisionReason: "Cambio de programación" },
        user,
      );
      expect(await upcoming()).toEqual([]);
      const manual = (await post("matches/" + scheduled.matchId + "/games", {
        whiteId: scheduled.whiteId,
        result: "1-0",
        reason: "CHECKMATE",
        playedAt: "2026-11-27T15:00:00Z",
      })) as { id: string; status: string };
      expect(manual.status).toBe("COMPLETED");
      await post("games/" + manual.id + "/revisions", {
        result: "0-1",
        reason: "RESIGNATION",
        playedAt: "2026-11-27T15:00:00Z",
        revisionReason: "Acta corregida por el árbitro",
      });
      expect(
        await db.game.findUniqueOrThrow({ where: { id: manual.id } }),
      ).toMatchObject({ result: "0-1" });
      await writeResource(
        "DELETE",
        ["games", manual.id, "results"],
        { revisionReason: "Resultado retirado por revisión" },
        user,
      );
      expect(
        await db.game.findUniqueOrThrow({ where: { id: manual.id } }),
      ).toMatchObject({ result: null, status: "SCHEDULED" });
      expect(await db.revision.count({ where: { gameId: manual.id } })).toBe(2);
      await post("games/" + manual.id + "/results", {
        result: "1-0",
        reason: "CHECKMATE",
        playedAt: "2026-11-27T15:00:00Z",
        confirm: true,
      });
      expect(
        await db.game.findUniqueOrThrow({ where: { id: manual.id } }),
      ).toMatchObject({ result: "1-0", status: "COMPLETED" });
      await post("tournaments/" + t.id + "/playoffs");
      expect(
        await db.tournament.findUniqueOrThrow({ where: { id: t.id } }),
      ).toMatchObject({ championId: scheduled.whiteId, status: "COMPLETED" });
    }, 60000);
  },
);
