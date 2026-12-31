import { expect, test, type APIRequestContext } from "@playwright/test";
import { DateTime } from "luxon";
import type { Statistics } from "../types";

const origin = "http://localhost:3100";
const password = "test-password-12345";
const zone = "Europe/Prague";
const year = 2024;

test.use({ timezoneId: zone });

test.beforeEach(async ({ request }) => {
  expect((await request.post("http://localhost:3101/__reset")).ok()).toBeTruthy();
});

async function login(request: APIRequestContext, username = "alice") {
  const response = await request.post("/api/auth/login", { headers: { origin }, data: { username, password } });
  expect(response.status()).toBe(200);
  return { origin, cookie: response.headers()["set-cookie"].split(";")[0] };
}

async function seedStatistics(request: APIRequestContext) {
  const headers = await login(request);
  const projects: number[] = [];
  for (const name of ["Design", "Development"]) {
    const response = await request.post("/api/projects", { headers, data: { name } });
    expect(response.status()).toBe(201);
    projects.push((await response.json()).id);
  }
  const [design, development] = projects;
  const fixtures = [
    { date: "2023-12-31T23:59", time: "10:00", project_id: design },
    { date: "2024-01-01T00:15", time: "01:30", project_id: design },
    { date: "2024-07-15T12:00", time: "02:45", project_id: design },
    { date: "2024-01-20T12:00", time: "00:45", project_id: development },
    { date: "2024-01-31T23:59", time: "01:00", project_id: null },
    { date: "2024-02-01T00:00", time: "04:00", project_id: development },
    { date: "2025-01-01T00:00", time: "10:00", project_id: design },
    { date: "2024-01-15T12:00", time: "00:00", project_id: design },
  ];
  expect((await request.post("http://localhost:3101/__seed-tasks", {
    data: { tasks: fixtures.map(({ date, ...task }) => ({ ...task, created: DateTime.fromISO(date, { zone }).toUTC().toISO() })) },
  })).ok()).toBeTruthy();
  return { headers, design, development };
}

test("protects the statistics page and API and rejects invalid periods", async ({ request }) => {
  expect((await request.get("/api/statistics")).status()).toBe(401);
  const page = await request.get("/statistics", { maxRedirects: 0 });
  expect(page.status()).toBe(307);
  expect(page.headers().location).toBe("/login");
  const headers = await login(request);
  for (const query of ["period=week&year=2024", "year=0", "year=10000", "year=2024.5", "period=month&year=2024", "period=month&year=2024&month=13", "period=month&year=2024&month=0", "timeZone=invalid"]) {
    expect((await request.get(`/api/statistics?${query}`, { headers })).status()).toBe(400);
  }
});

test("sums calendar years and months by project without including another user's time", async ({ request, playwright }) => {
  const { headers, design, development } = await seedStatistics(request);
  const bob = await playwright.request.newContext({ baseURL: origin });
  try {
    const bobHeaders = await login(bob, "bob");
    expect((await bob.patch("/api/tasks", {
      headers: bobHeaders, data: { id: 2, time: "999:30", created: "2024-01-15T12:00:00Z" },
    })).status()).toBe(200);

    const yearly = await request.get(`/api/statistics?period=year&year=${year}&timeZone=${zone}`, { headers });
    expect(yearly.status()).toBe(200);
    expect(yearly.headers()["cache-control"]).toBe("no-store");
    expect(await yearly.json()).toEqual({
      period: "year", year, month: null, totalMinutes: 600,
      projects: [
        { id: development, name: "Development", minutes: 285 },
        { id: design, name: "Design", minutes: 255 },
        { id: null, name: "Bez projektu", minutes: 60 },
      ],
    });
    const january = await request.get(`/api/statistics?period=month&year=${year}&month=1&timeZone=${zone}`, { headers });
    expect(await january.json()).toEqual({
      period: "month", year, month: 1, totalMinutes: 195,
      projects: [
        { id: design, name: "Design", minutes: 90 },
        { id: null, name: "Bez projektu", minutes: 60 },
        { id: development, name: "Development", minutes: 45 },
      ],
    });
    const empty = await request.get(`/api/statistics?period=year&year=2022&timeZone=${zone}`, { headers });
    expect(await empty.json()).toMatchObject({ totalMinutes: 0, projects: [] });

    expect((await request.delete("/api/projects", { headers, data: { id: design } })).status()).toBe(200);
    const afterDelete: Statistics = await (await request.get(`/api/statistics?period=year&year=${year}&timeZone=${zone}`, { headers })).json();
    expect(afterDelete.totalMinutes).toBe(600);
    expect(afterDelete.projects).toContainEqual({ id: null, name: "Bez projektu", minutes: 315 });
  } finally {
    await bob.dispose();
  }
});

test("counts tasks beyond a single database page and durations above 24 hours", async ({ request }) => {
  const headers = await login(request);
  await request.post("http://localhost:3101/__seed-tasks", {
    data: { tasks: Array.from({ length: 501 }, () => ({ time: "25:30", created: "2024-06-15T12:00:00.000Z" })) },
  });
  const response = await request.get(`/api/statistics?period=year&year=${year}&timeZone=${zone}`, { headers });
  expect(response.status()).toBe(200);
  const statistics: Statistics = await response.json();
  expect(statistics.totalMinutes).toBe(501 * 1530);
  expect(statistics.projects).toEqual([{ id: null, name: "Bez projektu", minutes: 501 * 1530 }]);
});

test("navigates from the chart icon and displays year/month charts and an empty period", async ({ page, request }, testInfo) => {
  await seedStatistics(request);
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Username" }).fill("alice");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/");
  await page.getByRole("link", { name: "Statistics", exact: true }).click();
  await expect(page).toHaveURL("/statistics");
  await expect(page.getByRole("heading", { name: "Statistics", exact: true })).toBeVisible();
  await expect(page.getByLabel("Období").locator("option")).toHaveCount(2);
  await page.getByLabel("Rok", { exact: true }).fill(String(year));
  await expect(page.getByTestId("statistics-total")).toHaveText("10 h 0 min");
  const bars = page.getByRole("figure", { name: "Čas podle projektů", exact: true });
  await expect(bars.getByText("Design", { exact: true })).toBeVisible();
  await expect(bars.getByText("4 h 15 min", { exact: true })).toBeVisible();
  await expect(bars.getByText("Development", { exact: true })).toBeVisible();
  await expect(bars.getByText("Bez projektu", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Kruhový graf podílů projektů" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("statistics-year.png"), animations: "disabled", fullPage: true });

  await page.getByLabel("Období").selectOption("month");
  await page.getByLabel("Měsíc", { exact: true }).selectOption("1");
  await expect(page.getByTestId("statistics-total")).toHaveText("3 h 15 min");
  await expect(bars.getByText("1 h 30 min", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: testInfo.outputPath("statistics-month-mobile.png"), animations: "disabled", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByLabel("Rok", { exact: true }).fill("2022");
  await expect(page.getByText("Pro vybrané období zatím není zaznamenaný čas.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Kruhový graf podílů projektů" })).toHaveCount(0);
  await page.getByRole("link", { name: "← Task tracker", exact: true }).click();
  await expect(page).toHaveURL("/");
});
