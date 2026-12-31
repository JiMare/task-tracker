import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api";
import { revokeSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";

export const POST = apiHandler(async () => {
  await revokeSession();
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE, "", {
    ...sessionCookieOptions,
    maxAge: 0,
    expires: new Date(0),
  });
  return response;
});
