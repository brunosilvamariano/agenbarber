"use client";

import { usePlatform } from "@/components/providers/platform-provider";
import { api } from "@/lib/api";
import {
  AlertCircle,
  ArrowRight,
  LoaderCircle,
  Mail,
  Phone,
  Store,
  UserRound,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { LogoUpload } from "@/features/shop-profile/components/logo-upload";
import { AuthInput, PasswordInput } from "./auth-input";
import styles from "../styles/auth.module.css";

export function AuthForm() {
  const { setup, setSetup, register, error, busy, action, refresh, setPage } =
    usePlatform();
  const isRegister = register && !setup;
  const [logo, setLogo] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    void action(async () => {
      if (setup) {
        await api("/setup", "POST", body);
        setSetup(false);
      } else if (isRegister) {
        await api("/register", "POST", { ...body, logo });
      }
      await api("/login", "POST", body);
      const account = await refresh();
      setPage("overview", account.user.role, account.shop?.slug);
    });
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} aria-busy={busy}>
      {(setup || isRegister) && (
        <AuthInput
          label="Seu nome"
          name="name"
          icon={UserRound}
          required
          minLength={2}
          maxLength={100}
          autoComplete="name"
          placeholder="Como podemos chamar você?"
          disabled={busy}
        />
      )}
      {isRegister && (
        <div className={styles.fieldRow}>
          <AuthInput
            label="Nome da barbearia"
            name="shopName"
            icon={Store}
            required
            minLength={2}
            maxLength={120}
            autoComplete="organization"
            placeholder="Seu negócio"
            disabled={busy}
          />
          <AuthInput
            label="WhatsApp"
            name="phone"
            type="tel"
            icon={Phone}
            required
            maxLength={25}
            autoComplete="tel"
            placeholder="(11) 99999-9999"
            disabled={busy}
          />
        </div>
      )}
      {isRegister && (
        <LogoUpload value={logo} onChange={setLogo} disabled={busy} />
      )}
      <AuthInput
        label="E-mail"
        name="email"
        type="email"
        icon={Mail}
        required
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="voce@exemplo.com"
        disabled={busy}
      />
      <PasswordInput creating={setup || isRegister} disabled={busy} />
      {error && (
        <div className={styles.formError} role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      <button className={styles.submit} type="submit" disabled={busy}>
        <span>
          {busy
            ? "Só um instante…"
            : setup
              ? "Criar meu acesso"
              : isRegister
                ? "Criar minha conta"
                : "Entrar na minha conta"}
        </span>
        {busy ? (
          <LoaderCircle
            size={19}
            className={styles.spinner}
            aria-hidden="true"
          />
        ) : (
          <ArrowRight size={19} strokeWidth={1.7} aria-hidden="true" />
        )}
      </button>
    </form>
  );
}
