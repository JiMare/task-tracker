import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabase } from "@/service/supabase";
import type { AuthUser } from "@/types";

export const SESSION_COOKIE = "__Host-task-tracker-session";
export const SESSION_SECONDS = 12 * 60 * 60;
export const sessionCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: "/",
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

  const db = getSupabase();
  const { data: session, error: sessionError } = await db
    .from("app_sessions")
    .select("user_id")
    .eq("token_hash", hashToken(token))
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (sessionError) throw sessionError;
  if (!session) return null;

  const { data: user, error } = await db
    .from("app_users")
    .select("id, username")
    .eq("id", session.user_id)
    .eq("disabled", false)
    .maybeSingle();

  if (error) throw error;
  return user;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000);
  const { error } = await getSupabase().from("app_sessions").insert({
    token_hash: hashToken(token),
    user_id: userId,
    expires_at: expires.toISOString(),
  });

  if (error) throw error;
  return { token, expires };
}

export async function revokeSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;

  const { error } = await getSupabase()
    .from("app_sessions")
    .delete()
    .eq("token_hash", hashToken(token));

  if (error) throw error;
}
