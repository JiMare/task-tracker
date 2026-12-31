"use client";

import { useId } from "react";
import type { Project } from "@/types";

type Props = {
  projects: Project[];
  value: number | null;
  onChange: (value: number | null) => void;
  isDisabled?: boolean;
};

export function ProjectSelect({ projects, value, onChange, isDisabled }: Props) {
  const id = useId();

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-small text-foreground">Projekt</label>
      <div className="relative">
        <select
          id={id}
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
          disabled={isDisabled}
          className="h-10 w-full appearance-none rounded-xl border-0 bg-default-100 pl-3 pr-10 text-small text-foreground shadow-sm outline-none transition-colors hover:bg-default-200 disabled:opacity-50"
        >
          <option value="" className="bg-content1">Bez projektu</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id} className="bg-content1">{project.name}</option>
          ))}
        </select>
        <svg
          aria-hidden="true"
          focusable="false"
          className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-default-500 ${isDisabled ? "opacity-50" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </div>
  );
}
