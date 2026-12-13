"use client";
import { useState, type FormEvent } from "react";
import { Save, KeyRound } from "lucide-react";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api";
import { formatPhoneInput } from "@/lib/contact.mjs";
import { formatDocumentInput } from "@/lib/brazilian-formats.mjs";
import { displayPixKey } from "@/lib/manual-payments.mjs";
import type { ManualSettings } from "@/types/customer";
import ui from "@/features/customer/styles/customer.module.css";
import styles from "../styles/manual-finance.module.css";
export function ManualSettingsForm({
  settings,
  disabled,
  onSaved,
}: {
  settings: ManualSettings;
  disabled: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const [form, setForm] = useState(settings),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/business/finance/manual/settings", "PUT", {
        ...form,
        return_enabled: !!form.return_enabled,
      });
      await onSaved();
      setMessage("Pix e contato atualizados.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function keyInput(value: string) {
    return form.pix_type === "PHONE"
      ? formatPhoneInput(value)
      : ["CPF", "CNPJ"].includes(form.pix_type)
        ? formatDocumentInput(value, form.pix_type.toLowerCase())
        : value;
  }
  return (
    <details className={styles.settings} open={!settings.pix_configured}>
      <summary>
        <KeyRound size={20} />
        <span>
          Meu Pix e comprovantes
          <small>
            {settings.pix_configured
              ? "Dados disponíveis para seus clientes"
              : "Cadastre para oferecer Pix antecipado"}
          </small>
        </span>
      </summary>
      <form onSubmit={submit} className={ui.fields}>
        <fieldset disabled={disabled || busy} className={styles.formGrid}>
          <label>
            Tipo de chave
            <SelectField
              label="Tipo da chave Pix"
              value={form.pix_type}
              onChange={(v) => setForm({ ...form, pix_type: v, pix_key: "" })}
              options={[
                { value: "EMAIL", label: "E-mail" },
                { value: "PHONE", label: "Celular" },
                { value: "CPF", label: "CPF" },
                { value: "CNPJ", label: "CNPJ" },
                { value: "EVP", label: "Chave aleatória" },
              ]}
            />
          </label>
          <label>
            Chave Pix
            <input
              value={displayPixKey(form.pix_type, form.pix_key)}
              onChange={(e) =>
                setForm({ ...form, pix_key: keyInput(e.target.value) })
              }
              maxLength={254}
              placeholder="Chave da sua conta bancária"
              autoComplete="off"
            />
          </label>
          <label>
            Favorecido
            <input
              value={form.pix_holder}
              onChange={(e) => setForm({ ...form, pix_holder: e.target.value })}
              maxLength={120}
              placeholder="Nome exibido no banco"
            />
          </label>
          <label>
            WhatsApp dos comprovantes
            <input
              type="tel"
              inputMode="tel"
              value={formatPhoneInput(form.whatsapp)}
              onChange={(e) =>
                setForm({ ...form, whatsapp: formatPhoneInput(e.target.value) })
              }
              maxLength={16}
              placeholder="(00) 00000-0000"
            />
          </label>
        </fieldset>
        <p className={styles.note}>
          Use a chave da conta em que você recebe. O dinheiro vai direto para
          esse banco. Confira cada recebimento no aplicativo do banco antes de
          aprovar.
        </p>
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className={ui.success} role="status">
            {message}
          </p>
        )}
        <button className={ui.primary} disabled={busy || disabled}>
          <Save size={17} />
          {busy ? "Salvando…" : "Salvar Pix e contato"}
        </button>
      </form>
    </details>
  );
}
