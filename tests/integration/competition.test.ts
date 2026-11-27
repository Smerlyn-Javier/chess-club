import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "../../src/lib/prisma";
import {
  readResource,
  writeResource,
} from "../../src/modules/persistence/service";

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
        data: { clubId: club.id, userId: user, roles: ["CLUB_ADMIN"] },
      });
    });
    afterAll(async () => {
      if (oldSlug === undefined) delete process.env.CLUB_SLUG;
      else process.env.CLUB_SLUG = oldSlug;
      await db.$disconnect();
    });
    it("registra, inscribe, genera, confirma una sola vez y recalcula una corrección histórica", async () => {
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
      const t = (await post("tournaments", {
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
      await post(path + "/pairings");
      await post(path + "/pairings");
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
      const club = await db.club.findUniqueOrThrow({ where: { slug } });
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

      await post(endpoint + "/results", {
        result: "1-0",
        reason: "RESIGNATION",
        playedAt: "2026-06-12",
      });
      await Promise.all([
        post(endpoint + "/confirm"),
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
      await post(endpoint + "/revisions", {
        result: "0-1",
        reason: "RESIGNATION",
        playedAt: "2026-06-12",
        revisionReason: "Acta corregida",
      });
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
      await writeResource(
        "PATCH",
        ["games", scheduled.id],
        { scheduledAt: future },
        user,
      );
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
