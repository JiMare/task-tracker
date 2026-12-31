import "server-only";

import { ApiError } from "@/lib/api";
import { getSupabase } from "@/service/supabase";

export async function validateProjectId(value: unknown, userId: string): Promise<number | null> {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new ApiError(400, "Invalid project ID.");
  }

  const { data, error } = await getSupabase()
    .from("projects")
    .select("id")
    .eq("id", value)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError(404, "Project not found.");
  return value;
}
