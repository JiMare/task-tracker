import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api";

export const GET = apiHandler(async (_request, user) => NextResponse.json({ user }));
