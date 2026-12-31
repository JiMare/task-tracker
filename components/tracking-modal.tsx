import React, { useEffect, useState } from "react";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
} from "@nextui-org/react";
import { formatTime } from "@/utils/formatTime";
import { getNewTime } from "@/utils/getNewTime";
import { getTodaysTasks, recordTime } from "@/service/db";
import { DateTime } from "luxon";
import { Task } from "@/types";

type Props = {
  task: Task;
  isOpen: boolean;
  onOpenChange: () => void;
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
};

type SessionProps = Pick<Props, "task" | "setTasks"> & {
  onClose: () => void;
};

const TrackingSession: React.FC<SessionProps> = ({
  task,
  setTasks,
  onClose,
}) => {
  const [isTracking, setIsTracking] = useState(true);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [start] = useState(() => DateTime.now());
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isTracking) return;

    const interval = setInterval(() => {
      setElapsedTime((previous) => previous + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isTracking]);

  const onRecord = async () => {
    setError("");
    setIsSaving(true);
    try {
      await recordTime(task.id, getNewTime(task.time, elapsedTime));
      setTasks(await getTodaysTasks());
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to record time.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <ModalHeader className="flex flex-col gap-1">
        {task.name} {isTracking}
      </ModalHeader>
      <ModalBody>
        Start tracking: {start.toFormat("HH:mm:ss")}
        <h1>{formatTime(elapsedTime)}</h1>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button
          color="secondary"
          variant="flat"
          onClick={() => setIsTracking(false)}
        >
          Stop
        </Button>
      </ModalBody>
      <ModalFooter>
        {!isTracking && (
          <>
            <Button color="danger" onClick={onClose} isDisabled={isSaving}>
              Dismiss
            </Button>
            <Button
              color="success"
              isLoading={isSaving}
              onClick={onRecord}
            >
              Record
            </Button>
          </>
        )}
      </ModalFooter>
    </>
  );
};

export const TrackingModal: React.FC<Props> = ({
  task,
  isOpen,
  onOpenChange,
  setTasks,
}) => (
  <Modal
    isOpen={isOpen}
    backdrop="blur"
    onOpenChange={onOpenChange}
    isDismissable={false}
    hideCloseButton
  >
    <ModalContent>
      {(onClose) =>
        isOpen ? (
          <TrackingSession
            key={task.id}
            task={task}
            setTasks={setTasks}
            onClose={onClose}
          />
        ) : null
      }
    </ModalContent>
  </Modal>
);
