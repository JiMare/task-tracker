"use client";

import { FormEvent, useState, type Dispatch, type SetStateAction } from "react";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@nextui-org/react";
import { DateTime } from "luxon";
import { DeleteIcon, EditIcon } from "@/components/icons";
import { deleteTask, updateTask } from "@/service/db";
import { isToday } from "@/utils/isToday";
import type { Task } from "@/types";

type Props = {
  task: Task;
  setTasks: Dispatch<SetStateAction<Task[]>>;
  onTasksChanged: () => void;
  scope?: "today" | "history";
};

export function TaskActions({ task, setTasks, onTasksChanged, scope = "today" }: Props) {
  const originalDate = DateTime.fromISO(task.created);
  const [action, setAction] = useState<"edit" | "delete" | null>(null);
  const [name, setName] = useState(task.name);
  const [time, setTime] = useState(task.time);
  const [date, setDate] = useState(() => originalDate.toISODate() ?? "");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  function open(nextAction: "edit" | "delete") {
    setName(task.name);
    setTime(task.time);
    setDate(originalDate.toISODate() ?? "");
    setError("");
    setAction(nextAction);
  }

  function close() {
    if (!isSaving) setAction(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !action || (action === "edit" && !name.trim())) return;
    setError("");
    setIsSaving(true);

    try {
      if (action === "edit") {
        if (!/^\d{2,6}:[0-5]\d$/.test(time)) {
          throw new Error("Čas zadejte ve formátu HH:MM, například 01:30.");
        }
        const selectedDate = DateTime.fromISO(date);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !selectedDate.isValid) {
          throw new Error("Zadejte platné datum.");
        }
        const updatedDate = date === originalDate.toISODate() ? originalDate : selectedDate.set({
          hour: originalDate.hour,
          minute: originalDate.minute,
          second: originalDate.second,
          millisecond: originalDate.millisecond,
        });
        const created = updatedDate.toUTC().toISO();
        if (!created) throw new Error("Zadejte platné datum.");

        const { task: updatedTask } = await updateTask(task.id, { name: name.trim(), time, created });
        setTasks((previous) => previous
          .map((item) => item.id === task.id ? updatedTask : item)
          .filter((item) => scope === "today" ? isToday(item.created) : !isToday(item.created)));
      } else {
        await deleteTask(task.id);
        setTasks((previous) => previous.filter((item) => item.id !== task.id));
      }
      setAction(null);
      onTasksChanged();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Akci se nepodařilo dokončit. Zkuste to znovu.");
    } finally {
      setIsSaving(false);
    }
  }

  const isEditing = action === "edit";
  const hasChanges = name.trim() !== task.name || time !== task.time || date !== originalDate.toISODate();

  return (
    <>
      <div className="flex items-center justify-center gap-1">
        <Button
          isIconOnly
          size="sm"
          variant="light"
          className="text-white"
          aria-label={`Upravit úkol ${task.name}`}
          title="Upravit úkol"
          onPress={() => open("edit")}
        >
          <EditIcon />
        </Button>
        <Button
          isIconOnly
          size="sm"
          variant="light"
          color="danger"
          className="text-red-500"
          aria-label={`Smazat úkol ${task.name}`}
          title="Smazat úkol"
          onPress={() => open("delete")}
        >
          <DeleteIcon />
        </Button>
      </div>
      <Modal
        isOpen={action !== null}
        onClose={close}
        placement="center"
        backdrop="blur"
        hideCloseButton
        isDismissable={!isSaving}
        isKeyboardDismissDisabled={isSaving}
        classNames={{ base: isEditing ? "border border-emerald-300/60" : "border border-red-500/50" }}
      >
        <ModalContent>
          <form onSubmit={submit}>
            <ModalHeader>{isEditing ? "Upravit úkol" : "Smazat úkol"}</ModalHeader>
            <ModalBody>
              {isEditing ? (
                <>
                  <Input
                    autoFocus
                    isRequired
                    label="Název úkolu"
                    labelPlacement="outside"
                    placeholder=" "
                    variant="bordered"
                    value={name}
                    onValueChange={setName}
                    maxLength={200}
                    isDisabled={isSaving}
                  />
                  <Input
                    isRequired
                    label="Zaznamenaný čas"
                    labelPlacement="outside"
                    placeholder=" "
                    description="HH:MM, například 01:30 nebo 25:00."
                    variant="bordered"
                    value={time}
                    onValueChange={setTime}
                    pattern="[0-9]{2,6}:[0-5][0-9]"
                    maxLength={9}
                    isDisabled={isSaving}
                  />
                  <Input
                    isRequired
                    type="date"
                    label="Datum úkolu"
                    labelPlacement="outside"
                    placeholder=" "
                    variant="bordered"
                    value={date}
                    onValueChange={setDate}
                    min="0001-01-01"
                    max="9999-12-31"
                    isDisabled={isSaving}
                  />
                </>
              ) : (
                <p className="break-words">Opravdu chcete smazat úkol „<strong>{task.name}</strong>“?</p>
              )}
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            </ModalBody>
            <ModalFooter>
              <Button
                type="button"
                variant="light"
                autoFocus={!isEditing}
                isDisabled={isSaving}
                onPress={close}
              >
                Zrušit
              </Button>
              <Button
                type="submit"
                color={isEditing ? "success" : "danger"}
                className={isEditing ? "bg-emerald-300 text-emerald-950" : "bg-red-600 text-white"}
                isLoading={isSaving}
                isDisabled={isSaving || (isEditing && (!name.trim() || !time || !date || !hasChanges))}
              >
                {isEditing ? "Uložit" : "Ano, smazat"}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </>
  );
}
