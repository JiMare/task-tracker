import { NextResponse } from "next/server";
import { apiHandler, ApiError, readJson } from "@/lib/api";
import { getSupabase } from "@/service/supabase";

const fields = "id, name";

function projectName(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 200) {
    throw new ApiError(400, "Project name must contain 1 to 200 characters.");
  }
  return value.trim();
}

function projectId(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new ApiError(400, "Invalid project ID.");
  }
  return value;
}

export const GET = apiHandler(async (_request, user) => {
  const { data, error } = await getSupabase().from("projects")
    .select(fields).eq("user_id", user!.id).order("name", { ascending: true });
  if (error) throw error;
  return NextResponse.json(data);
});

export const POST = apiHandler(async (request, user) => {
  const body = await readJson(request);
  const name = projectName(body.name);
  const { data, error } = await getSupabase().from("projects")
    .insert({ name, user_id: user!.id }).select(fields).single();
  if (error) throw error;
  return NextResponse.json(data, { status: 201 });
});

export const PATCH = apiHandler(async (request, user) => {
  const body = await readJson(request);
  const id = projectId(body.id);
  const name = projectName(body.name);
  const { data, error } = await getSupabase().from("projects")
    .update({ name }).eq("id", id).eq("user_id", user!.id).select(fields);
  if (error) throw error;
  if (!data?.length) throw new ApiError(404, "Project not found.");
  return NextResponse.json(data[0]);
});

export const DELETE = apiHandler(async (request, user) => {
  const { id: value } = await readJson(request);
  const id = projectId(value);
  const { data, error } = await getSupabase().from("projects")
    .delete().eq("id", id).eq("user_id", user!.id).select("id");
  if (error) throw error;
  if (!data?.length) throw new ApiError(404, "Project not found.");
  return NextResponse.json({ success: true });
});
