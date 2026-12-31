"use client";

import { FormSelect } from "@/components/form-select";
import type { Project } from "@/types";

type Props = {
  projects: Project[];
  value: number | null;
  onChange: (value: number | null) => void;
  isDisabled?: boolean;
};

export function ProjectSelect({ projects, value, onChange, isDisabled }: Props) {
  return (
    <FormSelect label="Projekt" value={value ?? ""} onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)} disabled={isDisabled}>
      <option value="" className="bg-content1">Bez projektu</option>
      {projects.map((project) => (
        <option key={project.id} value={project.id} className="bg-content1">{project.name}</option>
      ))}
    </FormSelect>
  );
}
