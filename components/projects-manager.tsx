"use client";

import { FormEvent, ReactNode, useState } from "react";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@nextui-org/react";
import { DeleteIcon, EditIcon } from "@/components/icons";
import { addProject, deleteProject, renameProject } from "@/service/projects";
import type { Project } from "@/types";

type Props = {
  projects: Project[];
  onProjectsChanged: () => void;
  children: ReactNode;
};

export function ProjectsManager({ projects, onProjectsChanged, children }: Props) {
  const [view, setView] = useState<"list" | "create" | "edit" | "delete" | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  function open(nextView: NonNullable<typeof view>, selected: Project | null = null) {
    setProject(selected);
    setName(selected?.name ?? "");
    setError("");
    setView(nextView);
  }

  function close() {
    if (!isSaving) setView(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !view || view === "list") return;
    if (view !== "delete" && !name.trim()) return;
    setError("");
    setIsSaving(true);
    try {
      if (view === "create") await addProject(name.trim());
      else if (project && view === "edit") await renameProject(project.id, name.trim());
      else if (project && view === "delete") await deleteProject(project.id);
      onProjectsChanged();
      setView(view === "create" ? null : "list");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Akci se nepodařilo dokončit. Zkuste to znovu.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Button color="secondary" variant="bordered" onPress={() => open("list")}>Projects</Button>
        <div className="flex flex-wrap gap-3">
          <Button color="secondary" variant="bordered" onPress={() => open("create")}>Add new project</Button>
          {children}
        </div>
      </div>
      <Modal
        isOpen={view !== null}
        onClose={close}
        placement="center"
        backdrop="blur"
        isDismissable={!isSaving}
        isKeyboardDismissDisabled={isSaving}
        hideCloseButton={isSaving}
      >
        <ModalContent>
          <form onSubmit={submit}>
            <ModalHeader>
              {view === "list" ? "Projects" : view === "create" ? "Add new project" : view === "edit" ? "Upravit projekt" : "Smazat projekt"}
            </ModalHeader>
            <ModalBody>
              {view === "list" ? (
                projects.length ? (
                  <ul aria-label="Seznam projektů" className="max-h-80 overflow-y-auto divide-y divide-default-200">
                    {projects.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                        <span className="min-w-0 break-words">{item.name}</span>
                        <div className="flex shrink-0 gap-1">
                          <Button type="button" isIconOnly size="sm" variant="light" className="text-white" aria-label={`Upravit projekt ${item.name}`} onPress={() => open("edit", item)}><EditIcon size="0.95rem" /></Button>
                          <Button type="button" isIconOnly size="sm" variant="light" color="danger" className="text-red-500" aria-label={`Smazat projekt ${item.name}`} onPress={() => open("delete", item)}><DeleteIcon size="0.95rem" /></Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-default-500">Zatím nemáte žádné projekty.</p>
              ) : view === "delete" ? (
                <>
                  <p className="break-words">Opravdu chcete smazat projekt „<strong>{project?.name}</strong>“?</p>
                  <p className="text-small text-default-500">Úkoly zůstanou zachované bez přiřazeného projektu.</p>
                </>
              ) : (
                <Input
                  autoFocus
                  isRequired
                  label="Project name"
                  labelPlacement="outside"
                  placeholder=" "
                  variant="flat"
                  classNames={{ inputWrapper: "group-data-[focus-visible=true]:ring-0 group-data-[focus-visible=true]:ring-offset-0" }}
                  value={name}
                  onValueChange={setName}
                  maxLength={200}
                  isDisabled={isSaving}
                />
              )}
              {error && <p role="alert" className="text-small text-danger">{error}</p>}
            </ModalBody>
            <ModalFooter>
              {view === "list" ? (
                <Button type="button" variant="light" onPress={close}>Zavřít</Button>
              ) : (
                <>
                  <Button type="button" variant="light" isDisabled={isSaving} onPress={() => view === "create" ? close() : open("list")}>Zrušit</Button>
                  <Button
                    type="submit"
                    color={view === "delete" ? "danger" : "secondary"}
                    variant={view === "delete" ? "solid" : "bordered"}
                    className={view === "delete" ? "bg-red-600 text-white" : undefined}
                    isLoading={isSaving}
                    isDisabled={isSaving || (view !== "delete" && (!name.trim() || (view === "edit" && name.trim() === project?.name)))}
                  >
                    {view === "create" ? "Add +" : view === "edit" ? "Uložit" : "Ano, smazat"}
                  </Button>
                </>
              )}
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </>
  );
}
