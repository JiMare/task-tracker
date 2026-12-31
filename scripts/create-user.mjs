import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { hash } from "bcryptjs";
import { createClient } from "@supabase/supabase-js";
import nextEnv from "@next/env";
import { BCRYPT_COST, getPasswordError, normalizeUsername } from "../lib/credentials.mjs";

nextEnv.loadEnvConfig(process.cwd());

async function readPassword(prompt) {
  if (!stdin.isTTY) throw new Error("Run this command in an interactive terminal.");
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");

  return new Promise((resolve, reject) => {
    let value = "";
    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003" || char === "\u0004") {
          cleanup();
          reject(new Error("Cancelled."));
          return;
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") value = Array.from(value).slice(0, -1).join("");
        else if (char >= " " && char !== "\u001b") value += char;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--claim-existing")) {
    throw new Error("Usage: npm run user:create -- [--claim-existing]");
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");

  const terminal = createInterface({ input: stdin, output: stdout });
  const enteredUsername = await terminal.question("Username (3–64 letters, digits, dot, underscore or hyphen): ");
  terminal.close();
  const username = normalizeUsername(enteredUsername);
  if (!username) throw new Error("Invalid username.");

  const password = await readPassword("Password (at least 12 characters; input is hidden): ");
  const passwordError = getPasswordError(password);
  if (passwordError) throw new Error(passwordError);
  if (await readPassword("Confirm password: ") !== password) throw new Error("Passwords do not match.");

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: user, error } = await db.from("app_users").insert({
    id: randomUUID(),
    username,
    password_hash: await hash(password, BCRYPT_COST),
  }).select("id, username").single();

  if (error?.code === "23505") throw new Error("This username already exists.");
  if (error) throw new Error("Cannot create user. Check the Supabase configuration and run the database migration.");
  console.log(`Created user: ${user.username}`);

  if (args.includes("--claim-existing")) {
    const { error: claimError, count } = await db.from("tasks")
      .update({ user_id: user.id }, { count: "exact" }).is("user_id", null);
    if (claimError) throw new Error("User created, but assigning existing tasks failed. Assign their user_id in Supabase.");
    console.log(`Assigned ${count ?? 0} existing tasks.`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Cannot create user.");
  process.exitCode = 1;
});
