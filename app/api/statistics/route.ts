import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { apiHandler, ApiError } from "@/lib/api";
import { getSupabase } from "@/service/supabase";
import type { Project, ProjectStatistics, Statistics } from "@/types";

const pageSize = 500;

export const GET = apiHandler(async (request, user) => {
  const params = request.nextUrl.searchParams;
  const period = params.get("period") ?? "year";
  if (period !== "year" && period !== "month") throw new ApiError(400, "Choose a year or month.");

  const timeZone = params.get("timeZone") ?? "UTC";
  const now = DateTime.now().setZone(timeZone);
  if (!now.isValid) throw new ApiError(400, "Invalid time zone.");

  const yearValue = params.get("year") ?? String(now.year);
  const year = Number(yearValue);
  if (!/^\d{1,4}$/.test(yearValue) || year < 1 || year > 9999) throw new ApiError(400, "Invalid year.");
  const monthValue = params.get("month");
  const month = period === "month" ? Number(monthValue) : 1;
  if (period === "month" && (!monthValue || !/^\d{1,2}$/.test(monthValue) || month < 1 || month > 12)) {
    throw new ApiError(400, "Invalid month.");
  }

  const start = DateTime.fromObject({ year, month, day: 1 }, { zone: timeZone }).startOf("day");
  const end = period === "year" ? start.plus({ years: 1 }) : start.plus({ months: 1 });
  if (!start.isValid || !end.isValid) throw new ApiError(400, "Invalid period.");

  const db = getSupabase();
  const projectNames = new Map<number, string>();
  for (let offset = 0; ;) {
    const { data, error } = await db.from("projects").select("id, name")
      .eq("user_id", user!.id).order("id", { ascending: true }).range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!data?.length) break;
    for (const project of (data ?? []) as Project[]) projectNames.set(project.id, project.name);
    offset += data.length;
  }

  const totals = new Map<number | null, ProjectStatistics>();
  for (let offset = 0; ;) {
    const { data, error } = await db.from("tasks").select("time, project_id")
      .eq("user_id", user!.id)
      .gte("created", start.toUTC().toISO()!)
      .lt("created", end.toUTC().toISO()!)
      .order("id", { ascending: true }).range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!data?.length) break;
    for (const task of data ?? []) {
      const duration = /^(\d{2,6}):([0-5]\d)(?::00(?:\.0+)?)?$/.exec(task.time);
      if (!duration) throw new Error("Invalid recorded time.");
      const minutes = Number(duration[1]) * 60 + Number(duration[2]);
      if (!minutes) continue;
      const id: number | null = projectNames.has(task.project_id) ? task.project_id : null;
      const project = totals.get(id) ?? { id, name: id === null ? "Bez projektu" : projectNames.get(id)!, minutes: 0 };
      project.minutes += minutes;
      totals.set(id, project);
    }
    offset += data.length;
  }

  const projects = Array.from(totals.values()).sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name) || (a.id ?? 0) - (b.id ?? 0));
  const result: Statistics = {
    period,
    year,
    month: period === "month" ? month : null,
    totalMinutes: projects.reduce((total, project) => total + project.minutes, 0),
    projects,
  };
  return NextResponse.json(result);
});
