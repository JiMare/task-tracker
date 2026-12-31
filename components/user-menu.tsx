"use client";

import { useState } from "react";
import { Button } from "@nextui-org/button";
import { apiRequest } from "@/service/db";
import Link from "next/link";
import { ChartIcon } from "@/components/icons";

export function UserMenu({ username }: { username: string }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setIsSubmitting(true);
    setError("");
    try {
      await apiRequest("/api/auth/logout", { method: "POST", body: "{}" });
      window.location.replace("/login");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to sign out.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <Button as={Link} href="/statistics" role="link" isIconOnly size="sm" variant="light" aria-label="Statistics" className="text-foreground">
        <ChartIcon />
      </Button>
      <span className="text-sm text-default-500">{username}</span>
      <Button
        variant="bordered"
        size="sm"
        className="border-emerald-300 text-emerald-700 dark:text-emerald-300"
        isLoading={isSubmitting}
        onPress={logout}
      >
        Sign out
      </Button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
