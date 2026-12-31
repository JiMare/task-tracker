"use client";

import { useCallback, useEffect, useState } from "react";
import { HistoryTable } from "@/components/history-table";
import { TaskTable } from "@/components/task-table";
import { subtitle } from "@/components/primitives";
import { getProjects } from "@/service/projects";
import type { Project } from "@/types";

export function TaskLists() {
  const [tasksVersion, setTasksVersion] = useState(0);
  const onTasksChanged = useCallback(() => setTasksVersion((version) => version + 1), []);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectError, setProjectError] = useState("");

  useEffect(() => {
    let active = true;
    getProjects().then((response) => {
      if (active) {
        setProjects(response);
        setProjectError("");
      }
    }).catch((error: unknown) => {
      if (active) setProjectError(error instanceof Error ? error.message : "Unable to load projects.");
    });
    return () => { active = false; };
  }, [tasksVersion]);

  return (
    <>
      {projectError && <p role="alert" className="mb-4 text-small text-danger">{projectError}</p>}
      <TaskTable refreshKey={tasksVersion} onTasksChanged={onTasksChanged} projects={projects} />
      <h2 className={subtitle()}>Tasks history</h2>
      <HistoryTable refreshKey={tasksVersion} onTasksChanged={onTasksChanged} projects={projects} />
    </>
  );
}
