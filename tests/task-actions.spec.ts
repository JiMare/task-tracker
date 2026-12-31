import { expect, test } from "@playwright/test";
import { DateTime } from "luxon";

const origin = "http://localhost:3100";
const password = "test-password-12345";

test.use({ timezoneId: "Europe/Prague" });

test.beforeEach(async ({ request }) => {
  expect((await request.post("http://localhost:3101/__reset")).ok()).toBeTruthy();
});

test("renames and deletes owned tasks while preserving time and other users' tasks", async ({ request }) => {
  const login = await request.post("/api/auth/login", {
    headers: { origin }, data: { username: "alice", password },
  });
  expect(login.status()).toBe(200);
  const headers = { origin, cookie: login.headers()["set-cookie"].split(";")[0] };

  const recorded = await request.patch("/api/tasks", { headers, data: { id: 1, time: "01:30" } });
  expect(recorded.status()).toBe(200);
  const renamed = await request.patch("/api/tasks", { headers, data: { id: 1, name: " Renamed task " } });
  expect(renamed.status()).toBe(200);
  expect(await (await request.get("/api/tasks", { headers })).json())
    .toEqual([expect.objectContaining({ id: 1, name: "Renamed task", time: "01:30" })]);

  for (const name of [" ", "x".repeat(201), null]) {
    expect((await request.patch("/api/tasks", { headers, data: { id: 1, name } })).status()).toBe(400);
  }
  expect((await request.patch("/api/tasks", { headers, data: { id: 1 } })).status()).toBe(400);
  expect((await request.patch("/api/tasks", { headers, data: { id: 2, name: "Other user's task" } })).status()).toBe(404);
  expect((await request.delete("/api/tasks", { headers, data: { id: 2 } })).status()).toBe(404);
  expect((await request.delete("/api/tasks", { headers, data: { id: 1.5 } })).status()).toBe(400);
  expect((await request.delete("/api/tasks", { headers, data: { id: 999 } })).status()).toBe(404);
  expect((await request.delete("/api/tasks", { headers: { ...headers, origin: "https://other.invalid" }, data: { id: 1 } })).status()).toBe(403);

  const removed = await request.delete("/api/tasks", { headers, data: { id: 1 } });
  expect(removed.status()).toBe(200);
  expect(await (await request.get("/api/tasks", { headers })).json()).toEqual([]);
  expect((await request.patch("/api/tasks", { headers, data: { id: 1, name: "Deleted task" } })).status()).toBe(404);

  const bobLogin = await request.post("/api/auth/login", {
    headers: { origin }, data: { username: "bob", password },
  });
  expect(bobLogin.status()).toBe(200);
  const bobTasks = await request.get("/api/tasks", {
    headers: { cookie: bobLogin.headers()["set-cookie"].split(";")[0] },
  });
  expect(await bobTasks.json()).toEqual([expect.objectContaining({ id: 2, name: "Bob private task" })]);
});

test("edits today's task and deletes it only after confirming the modal", async ({ page }, testInfo) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username" }).fill("alice");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");

  const table = page.getByRole("grid", { name: "Today's tasks" });
  await expect(table.getByText("Alice private task", { exact: true })).toBeVisible();
  const editButton = table.getByRole("button", { name: "Upravit úkol Alice private task", exact: true });
  await expect(editButton).toHaveCSS("color", "rgb(255, 255, 255)");
  await editButton.click();
  const edit = page.getByRole("dialog", { name: "Upravit úkol" });
  await expect(edit.getByLabel("Název úkolu")).toHaveValue("Alice private task");
  await expect(edit.getByLabel("Zaznamenaný čas")).toHaveValue("00:00");
  await expect(edit.getByLabel("Datum úkolu")).toHaveValue(DateTime.now().setZone("Europe/Prague").toISODate()!);
  await edit.getByLabel("Název úkolu").fill("Upravený úkol");
  await edit.getByLabel("Zaznamenaný čas").fill("25:45");
  await edit.getByLabel("Název úkolu").press("Enter");
  await expect(edit).not.toBeVisible();
  await expect(table.getByText("Upravený úkol", { exact: true })).toBeVisible();
  await expect(table.getByText("25:45", { exact: true })).toBeVisible();
  await page.reload();
  await expect(table.getByText("Upravený úkol", { exact: true })).toBeVisible();
  await expect(table.getByText("25:45", { exact: true })).toBeVisible();

  const deleteRequests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "DELETE" && request.url().includes("/api/tasks")) deleteRequests.push(request.url());
  });
  const deleteButton = table.getByRole("button", { name: "Smazat úkol Upravený úkol", exact: true });
  await deleteButton.click();
  const confirmation = page.getByRole("dialog", { name: "Smazat úkol" });
  await expect(confirmation).toContainText("Opravdu chcete smazat úkol „Upravený úkol“?");
  expect(deleteRequests).toHaveLength(0);
  await confirmation.getByRole("button", { name: "Zrušit", exact: true }).click();
  await expect(confirmation).not.toBeVisible();
  await expect(table.getByText("Upravený úkol", { exact: true })).toBeVisible();
  expect(deleteRequests).toHaveLength(0);

  await deleteButton.click();
  await expect(confirmation).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("delete-confirmation.png"), animations: "disabled" });
  await confirmation.getByRole("button", { name: "Ano, smazat", exact: true }).click();
  await expect(confirmation).not.toBeVisible();
  await expect(table.getByText("Upravený úkol", { exact: true })).toHaveCount(0);
  expect(deleteRequests).toHaveLength(1);
  await page.reload();
  await expect(table.getByText("Upravený úkol", { exact: true })).toHaveCount(0);
  await expect(table.getByText("No rows to display.")).toBeVisible();
});

test("updates all editable fields and rejects invalid dates without changing the task", async ({ request }) => {
  const login = await request.post("/api/auth/login", {
    headers: { origin }, data: { username: "alice", password },
  });
  expect(login.status()).toBe(200);
  const headers = { origin, cookie: login.headers()["set-cookie"].split(";")[0] };

  const updated = await request.patch("/api/tasks", {
    headers, data: { id: 1, name: "Updated task", time: "25:30", created: "2026-02-28T15:45:00+01:00" },
  });
  expect(updated.status()).toBe(200);
  expect(await updated.json()).toMatchObject({
    success: true,
    task: { id: 1, name: "Updated task", time: "25:30", created: "2026-02-28T14:45:00.000Z" },
  });

  for (const created of ["2026-02-30T12:00:00Z", "2026-01-01", "2026-01-01T10:00:00", "not-a-date", "0000-01-01T00:00:00Z", null]) {
    const invalid = await request.patch("/api/tasks", { headers, data: { id: 1, name: "Invalid update", created } });
    expect(invalid.status()).toBe(400);
  }
  expect((await request.patch("/api/tasks", { headers, data: { id: 1, time: "12:60" } })).status()).toBe(400);
  expect((await request.patch("/api/tasks", { headers, data: { id: 2, created: "2026-01-01T12:00:00Z" } })).status()).toBe(404);
  expect(await (await request.get("/api/tasks", { headers })).json()).toEqual([
    expect.objectContaining({ id: 1, name: "Updated task", time: "25:30", created: "2026-02-28T14:45:00.000Z" }),
  ]);
});

test("uses the requested local day's boundaries for today's tasks", async ({ request }) => {
  const login = await request.post("/api/auth/login", {
    headers: { origin }, data: { username: "alice", password },
  });
  expect(login.status()).toBe(200);
  const headers = { origin, cookie: login.headers()["set-cookie"].split(";")[0] };

  for (const timeZone of ["Europe/Prague", "Pacific/Kiritimati", "America/Los_Angeles"]) {
    const start = DateTime.now().setZone(timeZone).startOf("day");
    const path = `/api/tasks?scope=today&timeZone=${encodeURIComponent(timeZone)}`;
    for (const [created, count] of [
      [start.plus({ minutes: 15 }).toUTC().toISO(), 1],
      [start.minus({ minutes: 1 }).toUTC().toISO(), 0],
      [start.plus({ days: 1 }).toUTC().toISO(), 0],
    ] as const) {
      expect((await request.patch("/api/tasks", { headers, data: { id: 1, created } })).status()).toBe(200);
      const tasks = await request.get(path, { headers });
      expect(tasks.status()).toBe(200);
      expect(await tasks.json()).toHaveLength(count);
    }
  }
  expect((await request.get("/api/tasks?scope=today&timeZone=invalid", { headers })).status()).toBe(400);
});

test("moves an edited task to its new date in history without reloading", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username" }).fill("alice");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");

  const table = page.getByRole("grid", { name: "Today's tasks" });
  await table.getByRole("button", { name: "Upravit úkol Alice private task", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Upravit úkol" });
  const yesterday = DateTime.now().setZone("Europe/Prague").minus({ days: 1 });
  await edit.getByLabel("Název úkolu").fill("Úkol v historii");
  await edit.getByLabel("Zaznamenaný čas").fill("02:15");
  await edit.getByLabel("Datum úkolu").fill(yesterday.toISODate()!);
  await edit.getByRole("button", { name: "Uložit", exact: true }).click();

  await expect(edit).not.toBeVisible();
  await expect(table.getByText("Úkol v historii", { exact: true })).toHaveCount(0);
  const history = page.getByRole("grid", { name: "Example table with custom cells" });
  await expect(history.getByText("Úkol v historii", { exact: true })).toBeVisible();
  await expect(history.getByText("02:15", { exact: true })).toBeVisible();
  await expect(page.getByText(yesterday.toFormat("dd. MM. yyyy"), { exact: false })).toBeVisible();

  await page.reload();
  await expect(history.getByText("Úkol v historii", { exact: true })).toBeVisible();
  await expect(history.getByText("02:15", { exact: true })).toBeVisible();
  await expect(table.getByText("Úkol v historii", { exact: true })).toHaveCount(0);
});

test("edits and deletes historical tasks and moves them back to today without reloading", async ({ page, request }) => {
  const login = await request.post("/api/auth/login", {
    headers: { origin }, data: { username: "alice", password },
  });
  expect(login.status()).toBe(200);
  const headers = { origin, cookie: login.headers()["set-cookie"].split(";")[0] };
  const today = DateTime.now().setZone("Europe/Prague");
  for (const [name, days] of [["Historický úkol", 2], ["Historický úkol ke smazání", 3], ["Další historický úkol", 4]] as const) {
    const created = await request.post("/api/tasks", { headers, data: { name } });
    expect(created.status()).toBe(201);
    const [task] = await created.json();
    const dated = await request.patch("/api/tasks", {
      headers, data: { id: task.id, created: today.minus({ days }).set({ hour: 12 }).toUTC().toISO() },
    });
    expect(dated.status()).toBe(200);
  }

  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username" }).fill("alice");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");

  const todayTable = page.getByRole("grid", { name: "Today's tasks" });
  const historyTables = page.getByRole("grid", { name: "Example table with custom cells" });
  await expect(historyTables).toHaveCount(3);
  await page.getByRole("button", { name: "Upravit úkol Historický úkol", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Upravit úkol" });
  await expect(edit.getByLabel("Datum úkolu")).toHaveValue(today.minus({ days: 2 }).toISODate()!);
  await edit.getByLabel("Název úkolu").fill("Upravený historický úkol");
  await edit.getByLabel("Zaznamenaný čas").fill("03:20");
  await edit.getByLabel("Datum úkolu").fill(today.minus({ days: 1 }).toISODate()!);
  await edit.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(edit).not.toBeVisible();
  await expect(historyTables.getByText("Upravený historický úkol", { exact: true })).toBeVisible();
  await expect(historyTables.getByText("03:20", { exact: true })).toBeVisible();
  await expect(historyTables.getByText("Další historický úkol", { exact: true })).toBeVisible();
  await expect(page.getByText(today.minus({ days: 1 }).toFormat("dd. MM. yyyy"), { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Upravit úkol Upravený historický úkol", exact: true }).click();
  await edit.getByLabel("Datum úkolu").fill(today.toISODate()!);
  await edit.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(edit).not.toBeVisible();
  await expect(todayTable.getByText("Upravený historický úkol", { exact: true })).toBeVisible();
  await expect(todayTable.getByText("03:20", { exact: true })).toBeVisible();
  await expect(todayTable.getByText("Alice private task", { exact: true })).toBeVisible();
  await expect(historyTables.getByText("Upravený historický úkol", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Smazat úkol Historický úkol ke smazání", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "Smazat úkol" });
  await expect(confirmation).toContainText("Historický úkol ke smazání");
  await confirmation.getByRole("button", { name: "Zrušit", exact: true }).click();
  await expect(confirmation).not.toBeVisible();
  await expect(historyTables.getByText("Historický úkol ke smazání", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Smazat úkol Historický úkol ke smazání", exact: true }).click();
  await confirmation.getByRole("button", { name: "Ano, smazat", exact: true }).click();
  await expect(confirmation).not.toBeVisible();
  await expect(historyTables.getByText("Historický úkol ke smazání", { exact: true })).toHaveCount(0);
  await expect(historyTables.getByText("Další historický úkol", { exact: true })).toBeVisible();
  await expect(todayTable.getByText("Upravený historický úkol", { exact: true })).toBeVisible();

  await page.reload();
  await expect(historyTables.getByText("Historický úkol ke smazání", { exact: true })).toHaveCount(0);
  await expect(historyTables.getByText("Další historický úkol", { exact: true })).toBeVisible();
  await expect(todayTable.getByText("Upravený historický úkol", { exact: true })).toBeVisible();
  await expect(todayTable.getByText("03:20", { exact: true })).toBeVisible();
});
