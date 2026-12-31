import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { apiHandler, ApiError, readJson } from "@/lib/api";
import { getSupabase } from "@/service/supabase";
import type { Task } from "@/types";
import { validateProjectId } from "@/lib/projects";

const fields = "id, name, created, time, project_id";

export const GET = apiHandler(async (request, user) => {
  const scope = request.nextUrl.searchParams.get("scope") ?? "history";
  if (!["today", "history"].includes(scope)) throw new ApiError(400, "Invalid task scope.");

  let query = getSupabase().from("tasks").select(fields).eq("user_id", user!.id);
  if (scope === "today") {
    const timeZone = request.nextUrl.searchParams.get("timeZone") ?? "UTC";
    const today = DateTime.now().setZone(timeZone).startOf("day");
    if (!today.isValid) throw new ApiError(400, "Invalid time zone.");
    query = query.gte("created", today.toUTC().toISO()!).lt("created", today.plus({ days: 1 }).toUTC().toISO()!);
  }

  const { data, error } = await query.order("created", { ascending: false });
  if (error) throw error;
  return NextResponse.json(data);
});

export const POST = apiHandler(async (request, user) => {
  const { name, project_id } = await readJson(request);
  if (typeof name !== "string" || !name.trim() || name.trim().length > 200) {
    throw new ApiError(400, "Task name must contain 1 to 200 characters.");
  }

  const projectId = await validateProjectId(project_id, user!.id);

  const { data, error } = await getSupabase()
    .from("tasks")
    .insert({ name: name.trim(), time: "00:00", user_id: user!.id, project_id: projectId })
    .select(fields);
  if (error) throw error;
  return NextResponse.json(data, { status: 201 });
});

export const PATCH = apiHandler(async (request, user) => {
  const { id, name, time, created, project_id } = await readJson(request);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, "Invalid task ID.");
  }
  const updates: Partial<Pick<Task, "name" | "time" | "created" | "project_id">> = {};
  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 200) {
      throw new ApiError(400, "Task name must contain 1 to 200 characters.");
    }
    updates.name = name.trim();
  }
  if (time !== undefined) {
    if (typeof time !== "string" || !/^\d{2,6}:[0-5]\d$/.test(time)) {
      throw new ApiError(400, "Invalid recorded time.");
    }
    updates.time = time;
  }
  if (created !== undefined) {
    const parsedDate = typeof created === "string" ? DateTime.fromISO(created, { setZone: true }) : null;
    if (
      typeof created !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T/i.test(created) ||
      !/(Z|[+-]\d{2}:\d{2})$/i.test(created) ||
      !parsedDate?.isValid || parsedDate.year < 1 || parsedDate.year > 9999
    ) {
      throw new ApiError(400, "Invalid task date.");
    }
    updates.created = parsedDate.toUTC().toISO()!;
  }
  if (project_id !== undefined) updates.project_id = await validateProjectId(project_id, user!.id);
  if (!Object.keys(updates).length) {
    throw new ApiError(400, "Provide a task name, recorded time, date or project.");
  }

  const { data, error } = await getSupabase()
    .from("tasks")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user!.id)
    .select(fields);
  if (error) throw error;
  if (!data?.length) throw new ApiError(404, "Task not found.");
  return NextResponse.json({ success: true, task: data[0] });
});

export const DELETE = apiHandler(async (request, user) => {
  const { id } = await readJson(request);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, "Invalid task ID.");
  }

  const { data, error } = await getSupabase()
    .from("tasks")
    .delete()
    .eq("id", id)
    .eq("user_id", user!.id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new ApiError(404, "Task not found.");
  return NextResponse.json({ success: true });
});
