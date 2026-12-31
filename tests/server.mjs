// Isolated PostgREST fixture: tests never connect to the configured Supabase project.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { hash } from "bcryptjs";

const passwordHash = await hash("test-password-12345", 12);
const users = [
  { id: "00000000-0000-4000-8000-000000000001", username: "alice", password_hash: passwordHash, disabled: false },
  { id: "00000000-0000-4000-8000-000000000002", username: "bob", password_hash: passwordHash, disabled: false },
  { id: "00000000-0000-4000-8000-000000000003", username: "disabled", password_hash: passwordHash, disabled: true },
];
let sessions = [];
let attempts = new Map();
let tasks = [];
let sequence = 1;
let projects = [];
let projectSequence = 1;

const database = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost:3101");
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const json = (value, status = 200) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(value));
    };

    if (url.pathname === "/__reset" && request.method === "POST") {
      sessions = [];
      attempts = new Map();
      sequence = 3;
      projects = [];
      projectSequence = 1;
      tasks = [
        { id: 1, name: "Alice private task", time: "00:00", created: new Date().toISOString(), user_id: users[0].id, project_id: null },
        { id: 2, name: "Bob private task", time: "00:00", created: new Date().toISOString(), user_id: users[1].id, project_id: null },
      ];
      return json({ success: true });
    }
    if (url.pathname === "/__expire" && request.method === "POST") {
      sessions.forEach((session) => { session.expires_at = new Date(0).toISOString(); });
      return json({ success: true });
    }
    if (url.pathname === "/__seed-tasks" && request.method === "POST") {
      for (const item of body.tasks) {
        tasks.push({ id: sequence++, name: "Statistics fixture", time: "00:00", created: new Date().toISOString(), user_id: users[0].id, project_id: null, ...item });
      }
      return json({ success: true });
    }
    if (request.headers.apikey !== "test-only-service-key") return json({ message: "Forbidden" }, 403);

    if (url.pathname === "/rest/v1/rpc/consume_login_attempt") {
      const count = (attempts.get(body.login_username) ?? 0) + 1;
      attempts.set(body.login_username, count);
      return json([{ allowed: count <= 5, retry_after: 900 }]);
    }

    const table = url.pathname.replace("/rest/v1/", "");
    const rows = table === "app_users" ? users : table === "app_sessions" ? sessions : table === "tasks" ? tasks : table === "projects" ? projects : [];
    const matches = (row) => {
      for (const [field, filter] of url.searchParams) {
        if (["select", "order", "offset", "limit"].includes(field)) continue;
        const dot = filter.indexOf(".");
        const op = filter.slice(0, dot);
        const value = filter.slice(dot + 1);
        if (op === "eq" && String(row[field]) !== value) return false;
        if (op === "gt" && !(row[field] > value)) return false;
        if (op === "gte" && !(row[field] >= value)) return false;
        if (op === "lt" && !(row[field] < value)) return false;
      }
      return true;
    };
    let result = rows.filter(matches);

    if (request.method === "GET") {
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = url.searchParams.get("limit");
      result = result.slice(offset, limit === null ? undefined : offset + Number(limit));
    }

    if (request.method === "POST") {
      const row = table === "tasks"
        ? { id: sequence++, created: new Date().toISOString(), ...body }
        : table === "projects" ? { id: projectSequence++, ...body }
        : { ...body };
      rows.push(row);
      result = [row];
    } else if (request.method === "PATCH") {
      result.forEach((row) => Object.assign(row, body));
    } else if (request.method === "DELETE") {
      if (table === "app_sessions") sessions = sessions.filter((row) => !matches(row));
      if (table === "app_login_attempts") attempts.delete(url.searchParams.get("username")?.slice(3));
      if (table === "tasks") tasks = tasks.filter((row) => !matches(row));
      else if (table === "projects") {
        const removedIds = new Set(result.map((row) => row.id));
        projects = projects.filter((row) => !matches(row));
        tasks.forEach((task) => {
          if (removedIds.has(task.project_id)) task.project_id = null;
        });
      }
      else result = [];
    }

    const fields = url.searchParams.get("select");
    if (fields && fields !== "*") {
      result = result.map((row) => Object.fromEntries(fields.split(",").map((key) => [key.trim(), row[key.trim()]])));
    }
    if (request.headers.accept?.includes("vnd.pgrst.object")) {
      if (result.length !== 1) return json({ code: "PGRST116", details: "The result contains 0 rows" }, 406);
      return json(result[0]);
    }
    return json(result, request.method === "POST" ? 201 : 200);
  } catch {
    response.writeHead(500);
    response.end();
  }
});

await new Promise((resolve) => database.listen(3101, "localhost", resolve));
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "--port", "3100"], {
  stdio: "inherit",
  env: {
    ...process.env,
    SUPABASE_URL: "http://localhost:3101",
    SUPABASE_SERVICE_ROLE_KEY: "test-only-service-key",
    APP_ORIGIN: "http://localhost:3100",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_DIST_DIR: ".next-test",
  },
});

let closing = false;
function close() {
  if (closing) return;
  closing = true;
  app.kill("SIGTERM");
  database.close();
}
process.on("SIGINT", close);
process.on("SIGTERM", close);
app.on("exit", (code) => {
  database.close();
  process.exitCode = code ?? 0;
});
