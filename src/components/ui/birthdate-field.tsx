"use client";
import { useState } from "react";
import { formatBirthdateInput } from "@/lib/contact.mjs";
export function BirthdateField({
  name,
  label,
  value,
  defaultValue = "",
  onChange,
  disabled,
  required,
}: {
  name?: string;
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  const [internal, setInternal] = useState(() =>
    formatBirthdateInput(defaultValue),
  );
  return (
    <input
      type="text"
      name={name}
      aria-label={label}
      value={value === undefined ? internal : formatBirthdateInput(value)}
      inputMode="numeric"
      autoComplete="bday"
      placeholder="DD/MM/AAAA"
      maxLength={10}
      disabled={disabled}
      required={required}
      onChange={(event) => {
        const next = formatBirthdateInput(event.target.value);
        setInternal(next);
        onChange?.(next);
      }}
    />
  );
}
