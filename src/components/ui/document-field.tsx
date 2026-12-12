"use client";
import type { InputHTMLAttributes } from "react";
import { formatDocumentInput } from "@/lib/brazilian-formats.mjs";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & {
  kind: "cpf" | "cnpj";
  value: string;
  onChange: (value: string) => void;
};
export function DocumentField({ kind, value, onChange, ...props }: Props) {
  return (
    <input
      {...props}
      type="text"
      inputMode={kind === "cpf" ? "numeric" : "text"}
      autoCapitalize={kind === "cnpj" ? "characters" : "off"}
      autoComplete="off"
      placeholder={kind === "cpf" ? "000.000.000-00" : "00.000.000/0001-00"}
      maxLength={kind === "cpf" ? 14 : 18}
      value={formatDocumentInput(value, kind)}
      onChange={(event) =>
        onChange(formatDocumentInput(event.target.value, kind))
      }
    />
  );
}
