"use client";

import React, { useEffect, useState } from "react";
import {
  Table,
  TableHeader,
  TableBody,
  TableColumn,
  TableRow,
  TableCell,
  Chip,
  useDisclosure,
} from "@nextui-org/react";
import { Button } from "@nextui-org/button";
import { getDate } from "@/utils/getDate";
import { TrackingModal } from "./tracking-modal";
import { AddNewTask } from "./add-new-task";
import { TaskActions } from "./task-actions";
import { getTodaysTasks } from "@/service/db";
import { isToday } from "@/utils/isToday";
import { Task } from "@/types";

const columns = [
  { name: "Task name", uid: "name" },
  { name: "Date", uid: "date" },
  { name: "Recorded time", uid: "time" },
  { name: "Time-tracking", uid: "tracking" },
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
};

export const TaskTable: React.FC<Props> = ({ refreshKey = 0, onTasksChanged }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState("");
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const [trackingTask, setTrackingTask] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    getTodaysTasks().then((response) => {
      if (active) {
        setTasks(response);
        setError("");
      }
    }).catch((error: unknown) => {
      if (active) setError(error instanceof Error ? error.message : "Unable to load tasks.");
    });
    return () => { active = false; };
  }, [refreshKey]);

  const onOpenTrackingModal = React.useCallback((id: number) => {
    setTrackingTask(id);
    onOpen();
  }, [onOpen]);

  const renderCell = React.useCallback(
    (task: Task, columnKey: React.Key) => {
      const cellValue = task[columnKey as keyof Task];

      switch (columnKey) {
        case "name":
          return <span>{task.name}</span>;
        case "date":
          return (
            <Chip
              variant="flat"
              classNames={{
                base: dayColorMap[getDate(task.created).dayOfWeek],
                content: "drop-shadow shadow-black text-black",
              }}
            >
              {getDate(task.created).dayOfWeek} -{" "}
              {getDate(task.created).formattedDate}
            </Chip>
          );
        case "time":
          return <span>{task.time}</span>;
        case "actions":
          return isToday(task.created) ? (
            <TaskActions task={task} setTasks={setTasks} onTasksChanged={onTasksChanged} />
          ) : null;
        case "tracking":
          return isToday(task.created) ? (
            <Button
              color="secondary"
              onClick={() => onOpenTrackingModal(task.id)}
            >
              Start
            </Button>
          ) : (
            <span>can no longer be tracked</span>
          );

        default:
          return cellValue;
      }
    },
    [onOpenTrackingModal, onTasksChanged]
  );

  return (
    <>
      {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
      <div className="flex justify-end mb-5">
        <AddNewTask onAdd={setTasks} />
      </div>
      <Table aria-label="Today's tasks">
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
      {tasks.find((task) => task.id === trackingTask) && (
        <TrackingModal
          isOpen={isOpen}
          onOpenChange={onOpenChange}
          task={tasks.find((task) => task.id === trackingTask)!}
          setTasks={setTasks}
        />
      )}
    </>
  );
};
