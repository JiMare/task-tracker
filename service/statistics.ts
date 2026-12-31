import { apiRequest } from "@/service/db";
import type { Statistics, StatisticsPeriod } from "@/types";

export function getStatistics(period: StatisticsPeriod, year: number, month: number, signal: AbortSignal) {
  const params = new URLSearchParams({
    period,
    year: String(year),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  if (period === "month") params.set("month", String(month));
  return apiRequest<Statistics>(`/api/statistics?${params}`, { signal });
}
