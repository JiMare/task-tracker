"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@nextui-org/react";
import { apiRequest } from "@/service/db";

export function LoginModal() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError("");
    setIsSubmitting(true);

    try {
      await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      setPassword("");
      router.replace("/");
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to sign in. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen
      placement="center"
      backdrop="blur"
      isDismissable={false}
      isKeyboardDismissDisabled
      hideCloseButton
      classNames={{
        base: "mx-4 border-2 border-emerald-300/70 bg-content1 shadow-xl shadow-emerald-300/10",
        backdrop: "bg-background/70 backdrop-blur-md",
      }}
    >
      <ModalContent>
        <form onSubmit={onSubmit}>
          <ModalHeader className="flex flex-col gap-2 px-7 pt-7">
            <span className="text-sm font-medium text-emerald-600 dark:text-emerald-300">Task tracker</span>
            <h1 className="text-2xl font-semibold">Welcome back</h1>
            <p className="text-sm font-normal text-default-500">Sign in to your tasks and time tracking.</p>
          </ModalHeader>
          <ModalBody className="gap-5 px-7 py-4">
            <Input
              autoFocus
              isRequired
              label="Username"
              labelPlacement="outside"
              placeholder="Enter your username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              minLength={3}
              maxLength={64}
              variant="bordered"
              value={username}
              onValueChange={setUsername}
              isDisabled={isSubmitting}
              classNames={{ inputWrapper: "group-data-[focus=true]:border-default-200 group-data-[focus-visible=true]:ring-0 group-data-[focus-visible=true]:ring-offset-0" }}
            />
            <Input
              isRequired
              type="password"
              label="Password"
              labelPlacement="outside"
              placeholder="Enter your password"
              name="password"
              autoComplete="current-password"
              minLength={12}
              maxLength={72}
              description="At least 12 characters."
              variant="bordered"
              value={password}
              onValueChange={setPassword}
              isDisabled={isSubmitting}
              classNames={{ inputWrapper: "group-data-[focus=true]:border-default-200 group-data-[focus-visible=true]:ring-0 group-data-[focus-visible=true]:ring-offset-0" }}
            />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </ModalBody>
          <ModalFooter className="px-7 pb-7 pt-3">
            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={isSubmitting}
              isDisabled={!username.trim() || !password}
              className="border border-emerald-200 bg-emerald-300 font-semibold text-emerald-950 hover:bg-emerald-200"
            >
              Sign in
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
