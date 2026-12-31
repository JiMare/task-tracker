import { expect, test, type APIRequestContext } from "@playwright/test";
import { getPasswordError } from "../lib/credentials.mjs";

const origin = "http://localhost:3100";
const headers = { origin };
const password = "test-password-12345";

async function login(request: APIRequestContext, username = "alice") {
  const response = await request.post("/api/auth/login", { headers, data: { username, password } });
  expect(response.status()).toBe(200);
  return response;
}

test.beforeEach(async ({ request }) => {
  expect((await request.post("http://localhost:3101/__reset")).ok()).toBeTruthy();
});

test("enforces password length in characters and the bcrypt UTF-8 byte limit", () => {
  expect(getPasswordError("a".repeat(11))).not.toBeNull();
  expect(getPasswordError("a".repeat(12))).toBeNull();
  expect(getPasswordError("a".repeat(72))).toBeNull();
  expect(getPasswordError("a".repeat(73))).not.toBeNull();
  expect(getPasswordError("🔒".repeat(11))).not.toBeNull();
  expect(getPasswordError("🔒".repeat(18))).toBeNull();
  expect(getPasswordError("🔒".repeat(19))).not.toBeNull();
});

test("requires a session for every task operation and session/logout endpoints", async ({ request }) => {
  for (const path of ["/api/tasks?scope=today", "/api/tasks?scope=history", "/api/auth/session"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toBe("no-store");
  }
  for (const method of ["POST", "PATCH", "DELETE"]) {
    expect((await request.fetch("/api/tasks", { method, headers, data: {} })).status()).toBe(401);
  }
  expect((await request.post("/api/auth/logout", { headers, data: {} })).status()).toBe(401);
  for (const token of ["invalid", "A".repeat(43)]) {
    expect((await request.get("/api/tasks", {
      headers: { cookie: `__Host-task-tracker-session=${token}` },
    })).status()).toBe(401);
  }
  const home = await request.get("/", { maxRedirects: 0 });
  expect(home.status()).toBe(307);
  expect(home.headers().location).toBe("/login");
});

test("uses the same credential error for incorrect, absent and disabled accounts", async ({ request }) => {
  for (const username of ["alice", "missing", "disabled"]) {
    const response = await request.post("/api/auth/login", {
      headers, data: { username, password: "incorrect-password-12345" },
    });
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ error: "Invalid username or password." });
    expect(response.headers()["set-cookie"]).toBeUndefined();
  }
  const disabled = await request.post("/api/auth/login", { headers, data: { username: "disabled", password } });
  expect(disabled.status()).toBe(401);
});

test("sets a secure HttpOnly Strict cookie and revokes it on logout", async ({ request }) => {
  const response = await login(request, " ALICE ");
  const cookie = response.headers()["set-cookie"];
  expect(cookie).toContain("__Host-task-tracker-session=");
  expect(cookie).toMatch(/; Secure/i);
  expect(cookie).toMatch(/; HttpOnly/i);
  expect(cookie).toMatch(/; SameSite=strict/i);
  expect(cookie).toContain("Max-Age=43200");
  expect(cookie).toContain("Path=/");
  expect(cookie).not.toContain("Domain=");
  const cookiePair = cookie.split(";")[0];
  expect((await request.get("/api/auth/session", { headers: { cookie: cookiePair } })).status()).toBe(200);
  const logout = await request.post("/api/auth/logout", { headers: { ...headers, cookie: cookiePair }, data: {} });
  expect(logout.status()).toBe(200);
  expect(logout.headers()["set-cookie"]).toContain("Max-Age=0");
  expect((await request.get("/api/auth/session", { headers: { cookie: cookiePair } })).status()).toBe(401);
});

test("only returns and updates the signed-in user's tasks", async ({ playwright }) => {
  const alice = await playwright.request.newContext({ baseURL: origin });
  const bob = await playwright.request.newContext({ baseURL: origin });
  try {
    const aliceLogin = await login(alice);
    const bobLogin = await login(bob, "bob");
    // Explicit cookie headers also work with API clients that reject Secure cookies over HTTP.
    const aliceHeaders = { ...headers, cookie: aliceLogin.headers()["set-cookie"].split(";")[0] };
    const bobHeaders = { ...headers, cookie: bobLogin.headers()["set-cookie"].split(";")[0] };
    for (const scope of ["today", "history"]) {
      expect(await (await alice.get(`/api/tasks?scope=${scope}`, { headers: aliceHeaders })).json())
        .toEqual([expect.objectContaining({ name: "Alice private task" })]);
      expect(await (await bob.get(`/api/tasks?scope=${scope}`, { headers: bobHeaders })).json())
        .toEqual([expect.objectContaining({ name: "Bob private task" })]);
    }
    const otherTask = await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: 2, time: "01:00" } });
    expect(otherTask.status()).toBe(404);
    const update = await alice.patch("/api/tasks", { headers: aliceHeaders, data: { id: 1, time: "01:30" } });
    expect(update.status()).toBe(200);
    const created = await alice.post("/api/tasks", { headers: aliceHeaders, data: { name: "New task", user_id: "other-user" } });
    expect(created.status()).toBe(201);
    const aliceTasks = await (await alice.get("/api/tasks", { headers: aliceHeaders })).json();
    expect(aliceTasks).toHaveLength(2);
    expect(aliceTasks).toContainEqual(expect.objectContaining({ name: "New task" }));
    expect(aliceTasks).toContainEqual(expect.objectContaining({ id: 1, time: "01:30" }));
    expect(await (await bob.get("/api/tasks", { headers: bobHeaders })).json()).toHaveLength(1);
  } finally {
    await alice.dispose();
    await bob.dispose();
  }
});

test("rejects expired sessions and refreshes the token when signing in again", async ({ request }) => {
  const first = (await login(request)).headers()["set-cookie"].split(";")[0];
  const secondLogin = await request.post("/api/auth/login", { headers: { ...headers, cookie: first }, data: { username: "alice", password } });
  expect(secondLogin.status()).toBe(200);
  const second = secondLogin.headers()["set-cookie"].split(";")[0];
  expect(second).not.toBe(first);
  expect((await request.get("/api/tasks", { headers: { cookie: first } })).status()).toBe(401);
  await request.post("http://localhost:3101/__expire");
  expect((await request.get("/api/tasks", { headers: { cookie: second } })).status()).toBe(401);
});

test("rejects cross-origin writes, malformed bodies and excessive login attempts", async ({ request }) => {
  expect((await request.post("/api/auth/login", { headers: { origin: "https://other.invalid" }, data: { username: "alice", password } })).status()).toBe(403);
  expect((await request.post("/api/auth/login", { headers, data: "not-json" })).status()).toBe(415);
  expect((await request.post("/api/auth/login", { headers: { ...headers, "content-type": "application/json" }, data: "{" })).status()).toBe(400);
  expect((await request.post("/api/auth/login", { headers, data: { username: "alice", password: "x".repeat(5000) } })).status()).toBe(413);
  for (let i = 0; i < 5; i++) {
    expect((await request.post("/api/auth/login", { headers, data: { username: "alice", password: "wrong-password-12345" } })).status()).toBe(401);
  }
  const limited = await request.post("/api/auth/login", { headers, data: { username: "alice", password } });
  expect(limited.status()).toBe(429);
  expect(Number(limited.headers()["retry-after"])).toBeGreaterThan(0);
});

test("shows the modal without loading tasks, supports login, reload and logout", async ({ page }, testInfo) => {
  const taskRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/tasks")) taskRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page).toHaveURL("/login");
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("login-desktop.png") });
  expect(taskRequests).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(modal).toBeVisible();
  await page.getByRole("textbox", { name: "Username" }).fill("alice");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Alice private task").first()).toBeVisible();
  await expect(page.getByText("Bob private task")).toHaveCount(0);
  const cookie = (await page.context().cookies()).find((value) => value.name === "__Host-task-tracker-session");
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Strict" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("task-tracker-session");
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("keeps the login modal inside a mobile viewport and displays credential errors", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  const bounds = await modal.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(375);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(812);
  await page.screenshot({ path: testInfo.outputPath("login-mobile.png") });
  await page.getByRole("textbox", { name: "Username" }).fill("alice");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-12345");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(modal.getByRole("alert")).toHaveText("Invalid username or password.");
  await expect(page).toHaveURL("/login");
});
