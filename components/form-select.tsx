"use client";

import { useId, type SelectHTMLAttributes } from "react";

type Props = SelectHTMLAttributes<HTMLSelectElement> & { label: string };

export function FormSelect({ label, id: providedId, children, className = "", ...props }: Props) {
  const generatedId = useId();
  const id = providedId ?? generatedId;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-small text-foreground">{label}</label>
      <div className="relative">
        <select
          {...props}
          id={id}
          className={`h-10 w-full appearance-none rounded-xl border-0 bg-default-100 pl-3 pr-10 text-small text-foreground shadow-sm outline-none transition-colors hover:bg-default-200 disabled:opacity-50 ${className}`}
        >
          {children}
        </select>
        <svg
          aria-hidden="true"
          focusable="false"
          className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-default-500 ${props.disabled ? "opacity-50" : ""}`}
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
