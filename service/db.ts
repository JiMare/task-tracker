import type { Task } from "@/types";

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await response.json();

  if (!response.ok) {
    if (response.status === 401 && path !== "/api/auth/login") {
      window.location.replace("/login");
    }
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data as T;
}

export const getTodaysTasks = () => apiRequest<Task[]>("/api/tasks?scope=today");
export const getHistoryTasks = () => apiRequest<Task[]>("/api/tasks?scope=history");
export const addTask = (name: string) => apiRequest<Task[]>("/api/tasks", {
  method: "POST",
  body: JSON.stringify({ name }),
});
export const recordTime = (id: number, time: string) => apiRequest<{ success: boolean }>("/api/tasks", {
  method: "PATCH",
  body: JSON.stringify({ id, time }),
});
