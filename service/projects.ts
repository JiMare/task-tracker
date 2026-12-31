import { apiRequest } from "@/service/db";
import type { Project } from "@/types";

export const getProjects = () => apiRequest<Project[]>("/api/projects");

export const addProject = (name: string) => apiRequest<Project>("/api/projects", {
  method: "POST",
  body: JSON.stringify({ name }),
});

export const renameProject = (id: number, name: string) => apiRequest<Project>("/api/projects", {
  method: "PATCH",
  body: JSON.stringify({ id, name }),
});

export const deleteProject = (id: number) => apiRequest<{ success: boolean }>("/api/projects", {
  method: "DELETE",
  body: JSON.stringify({ id }),
});
