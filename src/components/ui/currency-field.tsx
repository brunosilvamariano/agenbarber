"use client";
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { formatReais, parseReaisToCents } from "@/lib/brazilian-formats.mjs";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type" | "onFocus" | "onBlur"
> & {
  value: string;
  onChange: (value: string) => void;
};
export function CurrencyField({ value, onChange, ...props }: Props) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.setCustomValidity(
      value.trim() && parseReaisToCents(value) === null
        ? "Informe um valor em reais, como 300,00."
        : "",
    );
  }, [value]);
  return (
    <input
      {...props}
      ref={input}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      maxLength={20}
      placeholder="R$ 0,00"
      value={editing ? value : formatReais(value)}
      onChange={(event) => {
        setEditing(true);
        onChange(event.target.value);
      }}
      onBlur={() => {
        setEditing(false);
        if (!props.readOnly && parseReaisToCents(value) !== null)
          onChange(formatReais(value, false));
      }}
    />
  );
}
