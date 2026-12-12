"use client";
import { useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { BirthdateField } from "@/components/ui/birthdate-field";
import { PhoneField } from "@/components/ui/phone-field";
import {
  phoneDigits,
  formatPhoneInput,
  parseBirthdate,
} from "@/lib/contact.mjs";
import { localDate } from "@/lib/calendar";
import type { CustomerAccount } from "@/types/customer";
import styles from "../styles/customer.module.css";
export function CustomerAuth({
  slug,
  onAuthenticated,
}: {
  slug: string;
  onAuthenticated: (account: CustomerAccount) => void;
}) {
  const [register, setRegister] = useState(true),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [identifier, setIdentifier] = useState(""),
    [phone, setPhone] = useState(""),
    [password, setPassword] = useState(""),
    [birthday, setBirthday] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [visible, setVisible] = useState(false);
  async function authenticate() {
    if (busy) return;
    setError("");
    if (register && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Informe seu e-mail para continuar.");
      return;
    }
    if (!register && !identifier.trim()) {
      setError("Informe seu celular com DDD ou seu e-mail.");
      return;
    }
    if (register && !/^\d{10,11}$/.test(phoneDigits(phone))) {
      setError("Informe seu celular com DDD.");
      return;
    }
    const birthDate = parseBirthdate(birthday);
    if (register && birthday && (!birthDate || birthDate > localDate())) {
      setError("Confira sua data de nascimento no formato DD/MM/AAAA.");
      return;
    }
    if (!password || (register && password.length < 10)) {
      setError(
        register
          ? "Crie uma senha com pelo menos 10 caracteres."
          : "Informe sua senha.",
      );
      return;
    }
    setBusy(true);
    try {
      await api(
        `/customer/${slug}/${register ? "register" : "login"}`,
        "POST",
        register
          ? { name, email, phone, password, birthday }
          : { identifier, password },
      );
      const result = await api<{ account: CustomerAccount }>(
        `/customer/${slug}/session`,
      );
      onAuthenticated(result.account);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function enter(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key === "Enter" &&
      (event.target as HTMLElement).tagName === "INPUT"
    ) {
      event.preventDefault();
      void authenticate();
    }
  }
  return (
    <div className={styles.auth} onKeyDown={enter}>
      <div
        className={styles.authModes}
        role="group"
        aria-label="Acesso do cliente"
      >
        <button
          type="button"
          aria-pressed={register}
          onClick={() => {
            setRegister(true);
            setError("");
          }}
        >
          Criar minha conta
        </button>
        <button
          type="button"
          aria-pressed={!register}
          onClick={() => {
            setRegister(false);
            setError("");
          }}
        >
          Já tenho conta
        </button>
      </div>
      <p className={styles.description}>
        {register
          ? "Salve seus horários, acompanhe suas visitas e tenha seu plano sempre à mão."
          : "Entre para consultar seus agendamentos e continuar de onde parou."}
      </p>
      <fieldset disabled={busy} className={styles.fields}>
        {register && (
          <label>
            Seu nome
            <input
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              placeholder="Nome e sobrenome"
            />
          </label>
        )}
        {register ? (
          <label>
            E-mail
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
              placeholder="voce@exemplo.com"
            />
          </label>
        ) : (
          <label>
            Celular ou e-mail
            <input
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              onBlur={() => {
                if (
                  !identifier.includes("@") &&
                  /^\d{10,11}$/.test(phoneDigits(identifier))
                )
                  setIdentifier(formatPhoneInput(identifier));
              }}
              maxLength={254}
              placeholder="(47) 99999-9999 ou seu e-mail"
            />
          </label>
        )}
        {register && (
          <label>
            WhatsApp com DDD
            <PhoneField value={phone} onChange={setPhone} />
          </label>
        )}
        <label>
          Senha
          <span className={styles.password}>
            <input
              type={visible ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={128}
              placeholder={register ? "Pelo menos 10 caracteres" : "Sua senha"}
            />
            <button
              type="button"
              aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        {register && (
          <label>
            <span className={styles.labelLine}>
              Data de nascimento <small>opcional</small>
            </span>
            <BirthdateField
              label="Sua data de nascimento"
              value={birthday}
              onChange={setBirthday}
            />
          </label>
        )}
      </fieldset>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button
        className={styles.primary}
        type="button"
        disabled={busy}
        onClick={() => void authenticate()}
      >
        {busy ? (
          <LoaderCircle size={18} className={styles.spinner} />
        ) : (
          <ArrowRight size={18} />
        )}{" "}
        {busy
          ? "Preparando seu acesso…"
          : register
            ? "Criar minha conta"
            : "Entrar na minha conta"}
      </button>
      <p className={styles.privacy}>
        <ShieldCheck size={16} />
        Seu acesso é pessoal. Seu histórico fica disponível na sua conta desta
        barbearia.
      </p>
    </div>
  );
}
