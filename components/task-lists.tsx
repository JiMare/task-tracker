"use client";

import { useCallback, useState } from "react";
import { HistoryTable } from "@/components/history-table";
import { TaskTable } from "@/components/task-table";
import { subtitle } from "@/components/primitives";

export function TaskLists() {
  const [tasksVersion, setTasksVersion] = useState(0);
  const onTasksChanged = useCallback(() => setTasksVersion((version) => version + 1), []);

  return (
    <>
      <TaskTable refreshKey={tasksVersion} onTasksChanged={onTasksChanged} />
      <h2 className={subtitle()}>Tasks history</h2>
      <HistoryTable refreshKey={tasksVersion} onTasksChanged={onTasksChanged} />
    </>
  );
}
