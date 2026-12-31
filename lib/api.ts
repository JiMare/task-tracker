import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import type { AuthUser } from "@/types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Handler = (request: NextRequest, user: AuthUser | null) => Promise<Response>;

export function apiHandler(handler: Handler, { public: isPublic = false } = {}) {
  return async (request: NextRequest) => {
    try {
      const user = isPublic ? null : await getCurrentUser();
      if (!isPublic && !user) throw new ApiError(401, "Please sign in again.");

      if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
        const origin = new URL(process.env.APP_ORIGIN || request.nextUrl.origin).origin;
        if (
          request.headers.get("origin") !== origin ||
          request.headers.get("sec-fetch-site") === "cross-site"
        ) {
          throw new ApiError(403, "Request origin is not allowed.");
        }
        if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
          throw new ApiError(415, "Content-Type must be application/json.");
        }
      }

      const response = await handler(request, user);
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch (error) {
      if (!(error instanceof ApiError)) {
        // Never log credentials, request bodies, tokens, or database error details.
        console.error("API request failed:", request.method, request.nextUrl.pathname);
      }
      return NextResponse.json(
        { error: error instanceof ApiError ? error.message : "Something went wrong. Please try again." },
        { status: error instanceof ApiError ? error.status : 500, headers: { "Cache-Control": "no-store" } },
      );
    }
  };
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "A JSON body is required.");

  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 4096) {
      await reader.cancel();
      throw new ApiError(413, "Request body is too large.");
    }
    chunks.push(value);
  }

  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "Invalid JSON body.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "A JSON object is required.");
  }
  return body as Record<string, unknown>;
}
