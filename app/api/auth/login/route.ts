import { compare, hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { apiHandler, ApiError, readJson } from "@/lib/api";
import { createSession, revokeSession, SESSION_COOKIE, SESSION_SECONDS, sessionCookieOptions } from "@/lib/auth";
import { BCRYPT_COST, getPasswordError, normalizeUsername } from "@/lib/credentials.mjs";
import { getSupabase } from "@/service/supabase";

// Match the bcrypt work even when the account does not exist.
let dummyHash: Promise<string> | undefined;

export const POST = apiHandler(async (request) => {
  const body = await readJson(request);
  const username = normalizeUsername(body.username);
  const password = body.password;
  if (!username || typeof password !== "string" || getPasswordError(password)) {
    throw new ApiError(401, "Invalid username or password.");
  }

  const db = getSupabase();
  const { data: limit, error: limitError } = await db.rpc("consume_login_attempt", {
    login_username: username,
  });
  if (limitError) throw limitError;
  if (!limit?.[0]?.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit?.[0]?.retry_after ?? 900) } },
    );
  }

  const { data: user, error } = await db
    .from("app_users")
    .select("id, username, password_hash, disabled")
    .eq("username", username)
    .maybeSingle();
  if (error) throw error;

  dummyHash ??= hash("unavailable-account-dummy-password", BCRYPT_COST);
  const matches = await compare(password, user?.password_hash ?? await dummyHash);
  if (!user || user.disabled || !matches) {
    throw new ApiError(401, "Invalid username or password.");
  }

  // A successful login gets a fresh token and invalidates the previous browser session.
  await revokeSession();
  const session = await createSession(user.id);
  const { error: resetError } = await db.from("app_login_attempts").delete().eq("username", username);
  if (resetError) throw resetError;

  const response = NextResponse.json({ user: { id: user.id, username: user.username } });
  response.cookies.set(SESSION_COOKIE, session.token, {
    ...sessionCookieOptions,
    maxAge: SESSION_SECONDS,
    expires: session.expires,
  });
  return response;
}, { public: true });
