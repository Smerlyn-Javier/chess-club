import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("un visitante puede navegar desde el inicio y debe autenticarse para administrar", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Caribe Media Chess Club/i }),
  ).toBeVisible();
  await page.goto("/rankings");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    /ranking/i,
  );
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("un administrador lleva la liga de siete jugadores desde la inscripción hasta el campeonato", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = process.env.E2E_ADMIN_EMAIL,
    password = process.env.E2E_ADMIN_PASSWORD;
  test.skip(
    !email || !password,
    "Se requiere un administrador del entorno de pruebas.",
  );
  const label = randomUUID().slice(0, 8);
  const season = "E2E Temporada " + label,
    tournament = "E2E Liga " + label;
  await page.goto("/login");
  await page
    .getByLabel("Correo electrónico", { exact: true })
    .first()
    .fill(email!);
  await page.getByLabel("Contraseña", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/account/);
  const ids: string[] = [];
  const names: string[] = [];
  for (let i = 1; i <= 7; i++) {
    await page.goto("/admin/players/new");
    const name = "E2E " + label + " " + i;
    await page.getByLabel("Nombre", { exact: true }).fill(name);
    await page.getByLabel("Apellido", { exact: true }).fill("Prueba");
    const created = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === "/api/v1/players",
    );
    await page.getByRole("button", { name: "Guardar jugador" }).click();
    const response = await created;
    expect(response.ok(), await response.text()).toBeTruthy();
    ids.push((await response.json()).data.id);
    names.push(name + " Prueba");
    await expect(page).toHaveURL(/\/admin\/players$/);
  }
  await page.goto("/admin/seasons");
  await page.getByLabel("Nombre de la temporada").fill(season);
  await page.getByLabel("Desde").fill("2026-10-01");
  await page.getByLabel("Hasta").fill("2026-12-31");
  await page.getByRole("button", { name: "Guardar temporada" }).click();
  await expect(page.getByText(season, { exact: true })).toBeVisible();
  await page.goto("/admin/tournaments/new");
  await page.getByLabel("Nombre del torneo").fill(tournament);
  await page
    .getByLabel("Temporada", { exact: true })
    .selectOption({ label: season });
  const next = () => page.getByRole("button", { name: "Continuar" }).click();
  await next();
  await page.getByLabel("Sistema").selectOption("LEAGUE_PLAYOFFS");
  await page.getByLabel("Vueltas").fill("3");
  await next();
  for (const name of names)
    await page.getByRole("checkbox", { name, exact: true }).check();
  for (let step = 3; step <= 7; step++) await next();
  await expect(page.getByText("63", { exact: true })).toBeVisible();
  await next();
  await page.getByLabel("Visible en el portal público").check();
  const created = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      r.url().endsWith("/api/v1/tournaments"),
  );
  await page.getByRole("button", { name: "Crear torneo" }).click();
  const response = await created;
  expect(response.ok(), await response.text()).toBeTruthy();
  const t = await response
    .json()
    .then((v) => v.data as { id: string; slug: string });
  const admin = "/admin/tournaments/" + t.id;
  await expect(page).toHaveURL(new RegExp(t.id + "$"));
  await page.goto(admin + "/pairings");
  await page
    .getByRole("button", { name: "Ver emparejamientos previstos" })
    .click();
  await expect(page.getByText("21 rondas · 63 partidas")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar generación" }).click();
  await expect(
    page.getByRole("button", { name: "Confirmar generación" }),
  ).toHaveCount(0);
  type Game = { id: string; whiteId: string; blackId: string; status: string };
  async function games(): Promise<Game[]> {
    const r = await page.request.get(
      "/api/v1/games?tournamentId=" + t.id + "&limit=200",
    );
    expect(r.ok(), await r.text()).toBeTruthy();
    return (await r.json()).data;
  }
  const league = await games();
  expect(league).toHaveLength(63);
  for (const id of ids)
    expect(
      league.filter((g) => g.whiteId === id || g.blackId === id),
    ).toHaveLength(18);
  async function post(path: string, data: object) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await page.request.post("/api/v1/" + path, { data });
      if (r.status() === 429 && attempt === 0) {
        const delay = Number(r.headers()["retry-after"]) || 60;
        await new Promise((resolve) => setTimeout(resolve, (delay + 1) * 1000));
        continue;
      }
      expect(r.ok(), await r.text()).toBeTruthy();
      return;
    }
  }
  // Repeated league fixtures use the same authenticated HTTP entry points as the results editor.
  async function scoreGames(fixtures: Game[]) {
    for (const g of fixtures) {
      await post("games/" + g.id + "/results", {
        result: ids.indexOf(g.whiteId) < ids.indexOf(g.blackId) ? "1-0" : "0-1",
        reason: "RESIGNATION",
        playedAt: new Date().toISOString(),
      });
      await post("games/" + g.id + "/confirm", {});
    }
  }
  await scoreGames(league);
  await page.goto(admin + "/standings");
  await expect(page.getByText(names[0], { exact: true })).toBeVisible();
  async function advance() {
    await page.goto(admin + "/playoffs");
    const r = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().endsWith("/playoffs"),
    );
    await page.getByRole("button", { name: "Resolver siguiente fase" }).click();
    const completed = await r;
    expect(completed.ok(), await completed.text()).toBeTruthy();
  }
  await advance();
  const semi = (await games()).filter((g) => g.status === "SCHEDULED");
  expect(semi).toHaveLength(2);
  await scoreGames(semi);
  await advance();
  const finalists = (await games()).filter((g) => g.status === "SCHEDULED");
  expect(finalists).toHaveLength(1);
  await page.goto("/admin/results?status=SCHEDULED");
  const card = page
    .locator("article")
    .filter({ hasText: tournament })
    .filter({ hasText: names[0] })
    .first();
  await card.getByText("Registrar resultado", { exact: true }).click();
  await card
    .getByLabel("Resultado", { exact: true })
    .selectOption(finalists[0].whiteId === ids[0] ? "1-0" : "0-1");
  await card.getByLabel("Finalización").selectOption("RESIGNATION");
  await card
    .getByLabel("Fecha real", { exact: false })
    .fill("2026-12-31T12:00");
  await card.getByRole("button", { name: "Enviar resultado" }).click();
  await expect(card).toHaveCount(0);
  await page.goto("/admin/results?status=RESULT_SUBMITTED");
  await page
    .locator("article")
    .filter({ hasText: tournament })
    .getByRole("button", { name: "Confirmar resultado" })
    .click();
  await expect(
    page.locator("article").filter({ hasText: tournament }),
  ).toHaveCount(0);
  await advance();
  const visitor = await browser.newContext({ baseURL });
  try {
    const result = await visitor.request.get("/api/v1/tournaments/" + t.id);
    expect((await result.json()).data).toMatchObject({
      championId: ids[0],
      status: "COMPLETED",
    });
    const publicPage = await visitor.newPage();
    await publicPage.goto("/tournaments/" + t.slug + "/standings");
    await expect(publicPage.getByText(names[0], { exact: true })).toBeVisible();
  } finally {
    await visitor.close();
  }
});

test("un administrador inspecciona y confirma un Excel sin duplicar jugadores", async ({
  page,
}) => {
  const email = process.env.E2E_ADMIN_EMAIL,
    password = process.env.E2E_ADMIN_PASSWORD;
  test.skip(
    !email || !password,
    "Se requiere un administrador del entorno de pruebas.",
  );
  await page.goto("/login");
  await page
    .getByLabel("Correo electrónico", { exact: true })
    .first()
    .fill(email!);
  await page.getByLabel("Contraseña", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/account/);

  const { default: ExcelJS } = await import("exceljs");
  const name = "E2E importación " + randomUUID().slice(0, 8);
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Plantilla").addRows([
    ["Nombre", "Apellido"],
    [name, "Prueba"],
  ]);
  const buffer = Buffer.from(await book.xlsx.writeBuffer());
  await page.goto("/admin/imports");
  await page
    .getByLabel("Libro Excel")
    .setInputFiles({
      name: "fixture-e2e.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer,
    });
  await page.getByRole("button", { name: "Inspeccionar hojas" }).click();
  await page
    .getByRole("combobox", { name: "Nombre", exact: true })
    .selectOption("Nombre");
  await page
    .getByRole("combobox", { name: "Apellido", exact: true })
    .selectOption("Apellido");
  const previewResponse = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" && r.url().endsWith("/api/v1/imports"),
  );
  await page.getByRole("button", { name: "Validar filas" }).click();
  const {
    data: { fileHash },
  } = await (await previewResponse).json();
  await expect(
    page.getByText("1 filas revisadas · 0 con errores"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(page.getByRole("status")).toHaveText("Importación registrada.");
  const duplicate = await page.request.post("/api/v1/imports", {
    headers: { Origin: new URL(page.url()).origin },
    multipart: {
      file: {
        name: "fixture-e2e.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer,
      },
      sheet: "Plantilla",
      firstName: "Nombre",
      lastName: "Apellido",
      confirm: "true",
      fileHash,
    },
  });
  expect(duplicate.ok(), await duplicate.text()).toBeTruthy();
  const players = await page.request.get(
    "/api/v1/players?q=" + encodeURIComponent(name),
  );
  expect((await players.json()).data).toHaveLength(1);
});
