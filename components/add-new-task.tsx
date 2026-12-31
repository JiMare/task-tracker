import React, { useState } from "react";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  useDisclosure,
  Input,
} from "@nextui-org/react";
import { Project, Task } from "@/types";
import { addTask } from "@/service/db";
import { ProjectSelect } from "@/components/project-select";

type Props = {
  onAdd: React.Dispatch<React.SetStateAction<Task[]>>;
  projects: Project[];
};

export const AddNewTask: React.FC<Props> = ({ onAdd, projects }) => {
  const [name, setName] = useState("");
  const [projectId, setProjectId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  const onAddTask = async (onClose: () => void) => {
    setError("");
    setIsSaving(true);
    try {
      const response = await addTask(name, projectId);
      onAdd((prev) => [...response, ...prev]);
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to add task.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Button
        color="secondary"
        variant="bordered"
        onClick={() => {
          setName("");
          setProjectId(null);
          setError("");
          onOpen();
        }}
      >
        Add new task
      </Button>
      <Modal isOpen={isOpen} backdrop="blur" onOpenChange={onOpenChange}>
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="flex flex-col gap-1">
                Add new task
              </ModalHeader>
              <ModalBody>
                <Input label="Task name" labelPlacement="outside" placeholder=" " variant="flat" type="text" value={name} onValueChange={setName} maxLength={200} isDisabled={isSaving} classNames={{ inputWrapper: "group-data-[focus-visible=true]:ring-0 group-data-[focus-visible=true]:ring-offset-0" }} />
                <ProjectSelect projects={projects} value={projectId} onChange={setProjectId} isDisabled={isSaving} />
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              </ModalBody>
              <ModalFooter>
                {name.trim() && (
                  <Button
                    color="secondary"
                    variant="bordered"
                    isLoading={isSaving}
                    onClick={() => onAddTask(onClose)}
                  >
                    Add +
                  </Button>
                )}
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
};
