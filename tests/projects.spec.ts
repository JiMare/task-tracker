import { expect, test, type APIRequestContext } from "@playwright/test";
import { DateTime } from "luxon";
import type { Project, Task } from "../types";

const origin = "http://localhost:3100";
const password = "test-password-12345";

test.use({ timezoneId: "Europe/Prague" });

test.beforeEach(async ({ request }) => {
  expect((await request.post("http://localhost:3101/__reset")).ok()).toBeTruthy();
});

async function login(request: APIRequestContext, username: string) {
  const response = await request.post("/api/auth/login", { headers: { origin }, data: { username, password } });
  expect(response.status()).toBe(200);
  return { origin, cookie: response.headers()["set-cookie"].split(";")[0] };
}

async function createProject(request: APIRequestContext, headers: Record<string, string>, name: string): Promise<Project> {
  const response = await request.post("/api/projects", { headers, data: { name } });
  expect(response.status()).toBe(201);
  return response.json();
}

test("requires a session for every project operation", async ({ request }) => {
  for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
    const response = await request.fetch("/api/projects", {
      method,
      headers: { origin },
      ...(method === "GET" ? {} : { data: { id: 1, name: "Project" } }),
    });
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toBe("no-store");
  }
});

test("keeps projects private, assigns at most one project and preserves tasks when a project is deleted", async ({ playwright }) => {
  const alice = await playwright.request.newContext({ baseURL: origin });
  const bob = await playwright.request.newContext({ baseURL: origin });
  try {
    const aliceHeaders = await login(alice, "alice");
    const bobHeaders = await login(bob, "bob");
    const first = await createProject(alice, aliceHeaders, "First project");
    const second = await createProject(alice, aliceHeaders, "Second project");
    const foreign = await createProject(bob, bobHeaders, "Bob's project");
    const ownProjects = await alice.get("/api/projects", { headers: aliceHeaders });
    expect(await ownProjects.json()).toEqual([first, second]);
    expect((await alice.patch("/api/projects", { headers: aliceHeaders, data: { id: foreign.id, name: "Other owner" } })).status()).toBe(404);
    expect((await alice.delete("/api/projects", { headers: aliceHeaders, data: { id: foreign.id } })).status()).toBe(404);
    expect((await alice.post("/api/projects", { headers: aliceHeaders, data: { name: " " } })).status()).toBe(400);
    expect((await alice.patch("/api/projects", { headers: aliceHeaders, data: { id: first.id, name: "x".repeat(201) } })).status()).toBe(400);
    expect((await alice.delete("/api/projects", { headers: aliceHeaders, data: { id: "1" } })).status()).toBe(400);

    const unassigned = await alice.post("/api/tasks", { headers: aliceHeaders, data: { name: "No project" } });
    expect(unassigned.status()).toBe(201);
    expect((await unassigned.json())[0].project_id).toBeNull();
    const assigned = await alice.post("/api/tasks", { headers: aliceHeaders, data: { name: "Assigned", project_id: first.id } });
    expect(assigned.status()).toBe(201);
    const [task]: Task[] = await assigned.json();
    expect(task.project_id).toBe(first.id);
    const replaced = await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: task.id, project_id: second.id } });
    expect(replaced.status()).toBe(200);
    expect((await replaced.json()).task.project_id).toBe(second.id);
    const detached = await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: task.id, project_id: null } });
    expect(detached.status()).toBe(200);
    expect((await detached.json()).task.project_id).toBeNull();
    for (const project_id of [foreign.id, 99999]) {
      expect((await alice.post("/api/tasks", { headers: aliceHeaders, data: { name: "Invalid assignment", project_id } })).status()).toBe(404);
      expect((await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: 1, project_id } })).status()).toBe(404);
    }
    for (const project_id of [[first.id, second.id], "1", -1]) {
      expect((await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: 1, project_id } })).status()).toBe(400);
    }
    expect((await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: 2, project_id: first.id } })).status()).toBe(404);

    expect((await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: 1, project_id: first.id } })).status()).toBe(200);
    expect((await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: task.id, project_id: first.id, time: "02:30", created: "2026-01-15T12:00:00Z" } })).status()).toBe(200);
    const renamed = await alice.patch("/api/projects", { headers: aliceHeaders, data: { id: first.id, name: " Renamed project " } });
    expect(renamed.status()).toBe(200);
    expect(await renamed.json()).toEqual({ id: first.id, name: "Renamed project" });
    expect((await alice.delete("/api/projects", { headers: aliceHeaders, data: { id: first.id } })).status()).toBe(200);
    const remainingTasks: Task[] = await (await alice.get("/api/tasks", { headers: aliceHeaders })).json();
    expect(remainingTasks).toHaveLength(3);
    expect(remainingTasks.every((item) => item.project_id === null)).toBe(true);
    expect(remainingTasks).toContainEqual(expect.objectContaining({ id: task.id, name: "Assigned", time: "02:30" }));
    expect(await (await bob.get("/api/projects", { headers: bobHeaders })).json()).toEqual([foreign]);
  } finally {
    await alice.dispose();
    await bob.dispose();
  }
});

test("creates, renames and deletes a project and assigns or clears it on current and historical tasks", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username" }).fill("alice");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");

  await page.getByRole("button", { name: "Add new project", exact: true }).click();
  const createProject = page.getByRole("dialog", { name: "Add new project" });
  await expect(createProject.getByRole("textbox")).toHaveCount(1);
  await createProject.getByLabel("Project name").fill("Web");
  await createProject.getByRole("button", { name: "Add +", exact: true }).click();
  await expect(createProject).not.toBeVisible();

  await page.getByRole("button", { name: "Add new task", exact: true }).click();
  const createTask = page.getByRole("dialog", { name: "Add new task" });
  await createTask.getByLabel("Task name").fill("Úkol s projektem");
  await createTask.getByLabel("Projekt", { exact: true }).selectOption({ label: "Web" });
  await createTask.getByRole("button", { name: "Add +", exact: true }).click();
  await expect(createTask).not.toBeVisible();
  const todayTable = page.getByRole("grid", { name: "Today's tasks" });
  const assignedRow = todayTable.getByRole("row").filter({ has: page.getByText("Úkol s projektem", { exact: true }) });
  await expect(assignedRow.getByText("Web", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Add new task", exact: true }).click();
  await createTask.getByLabel("Task name").fill("Volný úkol");
  await expect(createTask.getByLabel("Projekt", { exact: true })).toHaveValue("");
  await createTask.getByRole("button", { name: "Add +", exact: true }).click();
  await expect(createTask).not.toBeVisible();

  await page.getByRole("button", { name: "Upravit úkol Úkol s projektem", exact: true }).click();
  const editTask = page.getByRole("dialog", { name: "Upravit úkol" });
  await expect(editTask.getByLabel("Projekt", { exact: true }).locator("option:checked")).toHaveText("Web");
  await editTask.getByLabel("Datum úkolu").fill(DateTime.now().setZone("Europe/Prague").minus({ days: 1 }).toISODate()!);
  await editTask.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(editTask).not.toBeVisible();
  const history = page.getByRole("grid", { name: "Example table with custom cells" });
  await expect(history.getByText("Úkol s projektem", { exact: true })).toBeVisible();
  await expect(history.getByText("Web", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Projects", exact: true }).click();
  const projects = page.getByRole("dialog", { name: "Projects", exact: true });
  await projects.getByRole("button", { name: "Upravit projekt Web", exact: true }).click();
  const editProject = page.getByRole("dialog", { name: "Upravit projekt" });
  await editProject.getByLabel("Project name").fill("Nový název");
  await editProject.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(projects.getByText("Nový název", { exact: true })).toBeVisible();
  await projects.getByRole("button", { name: "Zavřít", exact: true }).click();
  await expect(projects).not.toBeVisible();
  await expect(history.getByText("Nový název", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Upravit úkol Úkol s projektem", exact: true }).click();
  await editTask.getByLabel("Projekt", { exact: true }).selectOption("");
  await editTask.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(editTask).not.toBeVisible();
  await expect(history.getByText("—", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Upravit úkol Úkol s projektem", exact: true }).click();
  await editTask.getByLabel("Projekt", { exact: true }).selectOption({ label: "Nový název" });
  await editTask.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(editTask).not.toBeVisible();
  await expect(history.getByText("Nový název", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await projects.getByRole("button", { name: "Smazat projekt Nový název", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "Smazat projekt" });
  await confirmation.getByRole("button", { name: "Zrušit", exact: true }).click();
  await expect(projects.getByText("Nový název", { exact: true })).toBeVisible();
  await projects.getByRole("button", { name: "Smazat projekt Nový název", exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath("delete-project.png"), animations: "disabled" });
  await confirmation.getByRole("button", { name: "Ano, smazat", exact: true }).click();
  await expect(projects.getByText("Zatím nemáte žádné projekty.")).toBeVisible();
  await projects.getByRole("button", { name: "Zavřít", exact: true }).click();
  await expect(history.getByText("Úkol s projektem", { exact: true })).toBeVisible();
  await expect(history.getByText("—", { exact: true })).toBeVisible();
  await expect(todayTable.getByText("Volný úkol", { exact: true })).toBeVisible();
  await page.reload();
  await expect(history.getByText("Úkol s projektem", { exact: true })).toBeVisible();
  await expect(history.getByText("—", { exact: true })).toBeVisible();
  await expect(todayTable.getByText("Volný úkol", { exact: true })).toBeVisible();
});
