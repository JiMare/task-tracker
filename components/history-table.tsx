"use client";

import { getHistoryTasks } from "@/service/db";
import React, { useEffect, useMemo, useState } from "react";
import { Project, Task } from "@/types";
import _ from "lodash";
import { getDate, getDayOfWeek } from "@/utils/getDate";
import { isToday } from "@/utils/isToday";
import { TaskActions } from "@/components/task-actions";
import {
  Chip,
  Table,
  TableHeader,
  TableBody,
  TableColumn,
  TableRow,
  TableCell,
} from "@nextui-org/react";

const columns = [
  { name: "Task name", uid: "name" },
  { name: "Project", uid: "project" },
  { name: "Recorded time", uid: "time" },
  { name: "Actions", uid: "actions" },
];

const dayColorMap: Record<string, string> = {
  Sunday: "bg-amber-200",
  Monday: "bg-red-500",
  Tuesday: "bg-sky-700",
  Wednesday: "bg-cyan-300",
  Thursday: "bg-amber-700",
  Friday: "bg-green-600",
  Saturday: "bg-fuchsia-600",
};

type Props = {
  refreshKey?: number;
  onTasksChanged: () => void;
  projects: Project[];
};

export const HistoryTable = ({ refreshKey = 0, onTasksChanged, projects }: Props) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState("");

  const getGroupedTasks = useMemo(() => {
    const historyTasks = tasks.filter((task) => !isToday(task.created));
    return _.groupBy(historyTasks, (task) => getDate(task.created).formattedDate);
  }, [tasks]);

  useEffect(() => {
    let active = true;
    getHistoryTasks().then((response) => {
      if (active) {
        setTasks(response);
        setError("");
      }
    }).catch((error: unknown) => {
      if (active) setError(error instanceof Error ? error.message : "Unable to load history.");
    });
    return () => { active = false; };
  }, [refreshKey]);

  const renderCell = React.useCallback(
    (task: Task, columnKey: React.Key) => {
      const cellValue = task[columnKey as keyof Task];
      switch (columnKey) {
        case "name":
          return <span>{task.name}</span>;
        case "project":
          return <span>{projects.find((project) => project.id === task.project_id)?.name ?? "—"}</span>;
        case "time":
          return <span>{task.time}</span>;
        case "actions":
          return <TaskActions task={task} setTasks={setTasks} onTasksChanged={onTasksChanged} scope="history" projects={projects} />;
        default:
          return cellValue;
      }
    },
    [onTasksChanged, projects]
  );

  return (
    <div className="flex flex-wrap gap-2">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {Object.entries(getGroupedTasks).map(([date, tasks]) => (
        <div key={date}>
          <div className="mb-2">
            <Chip
              variant="flat"
              classNames={{
                base: dayColorMap[getDayOfWeek(date)],
                content: "drop-shadow shadow-black text-black",
              }}
            >
              {getDayOfWeek(date)} - {date}
            </Chip>
          </div>
          <Table aria-label="Example table with custom cells">
            <TableHeader columns={columns}>
              {(column) => (
                <TableColumn
                  key={column.uid}
                  align={column.uid === "actions" ? "center" : "start"}
                >
                  {column.name}
                </TableColumn>
              )}
            </TableHeader>
            <TableBody emptyContent={"No rows to display."} items={tasks}>
              {(item) => (
                <TableRow key={item.id}>
                  {(columnKey) => (
                    <TableCell>{renderCell(item, columnKey)}</TableCell>
                  )}
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      ))}
    </div>
  );
};
