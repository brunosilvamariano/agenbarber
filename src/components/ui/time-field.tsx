"use client";
import { useState } from "react";
import { SelectField } from "./select-field";
import styles from "./date-field.module.css";
const hours = Array.from({ length: 24 }, (_, i) => ({
  value: String(i).padStart(2, "0"),
  label: String(i).padStart(2, "0"),
}));
const minutes = Array.from({ length: 60 }, (_, i) => ({
  value: String(i).padStart(2, "0"),
  label: String(i).padStart(2, "0"),
}));
export function TimeField({
  name,
  label,
  defaultValue = "09:00",
  value,
  onChange,
  required,
  disabled,
}: {
  name?: string;
  label: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  const [internal, setInternal] = useState(defaultValue),
    selected = value ?? internal;
  const [hour, minute] = selected.split(":");
  function change(next: string) {
    setInternal(next);
    onChange?.(next);
  }
  return (
    <span className={styles.time}>
      <input type="hidden" name={name} value={selected} disabled={disabled} />
      <SelectField
        label={`${label}: hora`}
        value={hour}
        required={required}
        disabled={disabled}
        onChange={(next) => change(`${next}:${minute || "00"}`)}
        options={hours}
      />
      <span aria-hidden="true">:</span>
      <SelectField
        label={`${label}: minuto`}
        value={minute}
        required={required}
        disabled={disabled}
        onChange={(next) => change(`${hour || "09"}:${next}`)}
        options={minutes}
      />
    </span>
  );
}
