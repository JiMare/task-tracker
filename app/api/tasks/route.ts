import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { apiHandler, ApiError, readJson } from "@/lib/api";
import { getSupabase } from "@/service/supabase";

const fields = "id, name, created, time";

export const GET = apiHandler(async (request, user) => {
  const scope = request.nextUrl.searchParams.get("scope") ?? "history";
  if (!["today", "history"].includes(scope)) throw new ApiError(400, "Invalid task scope.");

  let query = getSupabase().from("tasks").select(fields).eq("user_id", user!.id);
  if (scope === "today") {
    const today = DateTime.utc().startOf("day");
    query = query.gte("created", today.toISO()!).lt("created", today.plus({ days: 1 }).toISO()!);
  }

  const { data, error } = await query.order("created", { ascending: false });
  if (error) throw error;
  return NextResponse.json(data);
});

export const POST = apiHandler(async (request, user) => {
  const { name } = await readJson(request);
  if (typeof name !== "string" || !name.trim() || name.trim().length > 200) {
    throw new ApiError(400, "Task name must contain 1 to 200 characters.");
  }

  const { data, error } = await getSupabase()
    .from("tasks")
    .insert({ name: name.trim(), time: "00:00", user_id: user!.id })
    .select(fields);
  if (error) throw error;
  return NextResponse.json(data, { status: 201 });
});

export const PATCH = apiHandler(async (request, user) => {
  const { id, time } = await readJson(request);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, "Invalid task ID.");
  }
  if (typeof time !== "string" || !/^\d{2,6}:[0-5]\d$/.test(time)) {
    throw new ApiError(400, "Invalid recorded time.");
  }

  const { data, error } = await getSupabase()
    .from("tasks")
    .update({ time })
    .eq("id", id)
    .eq("user_id", user!.id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new ApiError(404, "Task not found.");
  return NextResponse.json({ success: true });
});
