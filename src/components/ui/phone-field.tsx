"use client";
import { useState, type InputHTMLAttributes } from "react";
import { formatPhoneInput } from "@/lib/contact.mjs";
type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange"
> & {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
};
export function PhoneField({
  value,
  defaultValue = "",
  onChange,
  ...props
}: Props) {
  const [internal, setInternal] = useState(() =>
    formatPhoneInput(defaultValue),
  );
  return (
    <input
      {...props}
      type="tel"
      inputMode="tel"
      autoComplete={props.autoComplete || "tel-national"}
      maxLength={24}
      placeholder={props.placeholder || "(47) 99999-9999"}
      value={value === undefined ? internal : formatPhoneInput(value)}
      onChange={(event) => {
        const next = formatPhoneInput(event.target.value);
        setInternal(next);
        onChange?.(next);
      }}
    />
  );
}
