"use client";
import { useState, useId, type KeyboardEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { PhoneField } from "@/components/ui/phone-field";
import { phoneDigits } from "@/lib/contact.mjs";
import type { CustomerAccount } from "@/types/customer";
import styles from "../styles/customer.module.css";
export function CustomerAuth({
  slug,
  embedded = false,
  shopName,
  onAuthenticated,
}: {
  slug: string;
  embedded?: boolean;
  shopName: string;
  onAuthenticated: (account: CustomerAccount) => void;
}) {
  const [register, setRegister] = useState(true),
    [name, setName] = useState(""),
    [identifier, setIdentifier] = useState(""),
    [phone, setPhone] = useState(""),
    [password, setPassword] = useState("");
  const passwordId = useId();
  const Heading = embedded ? "h2" : "h1";
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [visible, setVisible] = useState(false);
  async function authenticate() {
    if (busy) return;
    setError("");
    if (!register && !/^\d{10,11}$/.test(phoneDigits(identifier))) {
      setError("Informe seu celular com DDD.");
      return;
    }
    if (register && !/^\d{10,11}$/.test(phoneDigits(phone))) {
      setError("Informe seu celular com DDD.");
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
        register ? { name, phone, password } : { identifier, password },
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
    <div
      className={styles.auth}
      onKeyDown={enter}
      role="group"
      aria-label={`Acesso do cliente da ${shopName}`}
    >
      <div className={styles.customerWelcome}>
        <span>SEU ACESSO À {shopName.toLocaleUpperCase("pt-BR")}</span>
        <Heading>
          {register
            ? "Um cadastro. Seu cuidado em dia."
            : "Seu próximo cuidado começa aqui."}
        </Heading>
        <p>
          Seus horários, planos e histórico nesta barbearia, em um só lugar.
        </p>
      </div>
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
            setVisible(false);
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
            setVisible(false);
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
        <label>
          Celular com DDD
          <PhoneField
            value={register ? phone : identifier}
            onChange={register ? setPhone : setIdentifier}
          />
        </label>
        <label>
          Senha
          <span className={styles.password}>
            <input
              id={passwordId}
              type={visible ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={128}
              placeholder={register ? "Pelo menos 10 caracteres" : "Sua senha"}
            />
            <button
              type="button"
              aria-pressed={visible}
              aria-controls={passwordId}
              aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
          {register && (
            <small
              className={styles.passwordHint}
              data-ready={password.length >= 10}
            >
              {password.length >= 10
                ? "✓ Comprimento mínimo atingido"
                : "Use pelo menos 10 caracteres"}{" "}
              · {password.length}/128
            </small>
          )}
        </label>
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
