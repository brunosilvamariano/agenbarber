"use client";

import { Eye, EyeOff, LockKeyhole, type LucideIcon } from "lucide-react";
import { useState, type InputHTMLAttributes } from "react";
import styles from "../styles/auth.module.css";
import { formatPhoneInput } from "@/lib/contact.mjs";

type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: LucideIcon;
  hint?: string;
};

export function AuthInput({
  label,
  icon: Icon,
  hint,
  id,
  name,
  ...props
}: AuthInputProps) {
  const inputId = id || `auth-${name}`;
  return (
    <div className={styles.field}>
      <label htmlFor={inputId}>{label}</label>
      <div className={styles.inputContainer}>
        {Icon && (
          <Icon
            size={18}
            strokeWidth={1.5}
            className={styles.inputIcon}
            aria-hidden="true"
          />
        )}
        <input
          {...props}
          onInput={(event) => {
            if (props.type === "tel")
              event.currentTarget.value = formatPhoneInput(
                event.currentTarget.value,
              );
            props.onInput?.(event);
          }}
          id={inputId}
          name={name}
          aria-describedby={hint ? `${inputId}-hint` : undefined}
        />
      </div>
      {hint && (
        <span className={styles.fieldHint} id={`${inputId}-hint`}>
          {hint}
        </span>
      )}
    </div>
  );
}

export function PasswordInput({
  creating,
  disabled,
}: {
  creating: boolean;
  disabled: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={styles.field}>
      <label htmlFor="auth-password">Senha</label>
      <div className={styles.inputContainer}>
        <LockKeyhole
          size={18}
          strokeWidth={1.5}
          className={styles.inputIcon}
          aria-hidden="true"
        />
        <input
          id="auth-password"
          name="password"
          type={visible ? "text" : "password"}
          required
          minLength={creating ? 10 : 1}
          maxLength={128}
          autoComplete={creating ? "new-password" : "current-password"}
          placeholder={
            creating ? "Crie uma senha segura" : "Sua senha de acesso"
          }
          disabled={disabled}
          aria-describedby={creating ? "password-hint" : undefined}
        />
        <button
          type="button"
          className={styles.revealPassword}
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          aria-pressed={visible}
          disabled={disabled}
        >
          {visible ? (
            <EyeOff size={18} strokeWidth={1.5} />
          ) : (
            <Eye size={18} strokeWidth={1.5} />
          )}
        </button>
      </div>
      {creating && (
        <span className={styles.fieldHint} id="password-hint">
          Pelo menos 10 caracteres para proteger seu acesso.
        </span>
      )}
    </div>
  );
}
