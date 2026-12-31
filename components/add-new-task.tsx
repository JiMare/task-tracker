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
import { Task } from "@/types";
import { addTask } from "@/service/db";

type Props = {
  onAdd: React.Dispatch<React.SetStateAction<Task[]>>;
};

export const AddNewTask: React.FC<Props> = ({ onAdd }) => {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  const onAddTask = async (onClose: () => void) => {
    setError("");
    setIsSaving(true);
    try {
      const response = await addTask(name);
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
                <label>Task name</label>
                <Input type="text" value={name} onValueChange={setName} maxLength={200} isDisabled={isSaving} />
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
