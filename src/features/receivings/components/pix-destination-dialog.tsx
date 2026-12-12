"use client";
import { useState, type FormEvent } from "react";
import { Check, ShieldCheck, X, LoaderCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select-field";
import { formatDocumentInput } from "@/lib/brazilian-formats.mjs";
import { formatPhoneInput } from "@/lib/contact.mjs";
import { api } from "@/lib/api";
import {
  supportsSandboxPixLookup,
  sandboxPixLookupNotice,
} from "@/lib/pix-sandbox.mjs";
import styles from "../styles/receivings.module.css";

export function PixDestinationDialog({
  sandbox,
  onClose,
  onDone,
}: {
  sandbox: boolean;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [type, setType] = useState("CPF"),
    [key, setKey] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    if (sandbox && !supportsSandboxPixLookup(type, key)) {
      setError(sandboxPixLookupNotice);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/business/finance/pix-destination", "PUT", {
        key_type: type,
        key,
        password,
      });
      setPassword("");
      await onDone();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      labelledBy="destination-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className={styles.dialog}>
        <button
          className="modal-close"
          aria-label="Fechar cadastro da chave Pix"
          disabled={busy}
          onClick={onClose}
        >
          <X size={20} />
        </button>
        <span className={styles.kicker}>SEU DINHEIRO, NO SEU BANCO</span>
        <h2 id="destination-title">Seu destino Pix.</h2>
        <p>
          Cadastre uma chave de uma conta do mesmo titular dos seus
          recebimentos. Conferimos o nome e o documento pelo Asaas antes de
          salvar.
        </p>
        {sandbox && (
          <p id="sandbox-pix-notice" className={styles.warning}>
            {sandboxPixLookupNotice} A chave de teste também precisa pertencer
            ao titular cadastrado. Nenhum dinheiro real será movimentado.
          </p>
        )}
        <form onSubmit={save}>
          <fieldset disabled={busy} className={styles.fields}>
            <label>
              Tipo de chave
              <SelectField
                label="Tipo da chave Pix"
                value={type}
                onChange={(v) => {
                  setType(v);
                  setKey("");
                }}
                options={[
                  { value: "CPF", label: "CPF" },
                  { value: "CNPJ", label: "CNPJ" },
                  { value: "EMAIL", label: "E-mail" },
                  { value: "PHONE", label: "Celular" },
                  { value: "EVP", label: "Chave aleatória" },
                ]}
              />
            </label>
            <label>
              Chave Pix
              <input
                value={key}
                onChange={(e) =>
                  setKey(
                    ["CPF", "CNPJ"].includes(type)
                      ? formatDocumentInput(
                          e.target.value,
                          type === "CNPJ" ? "cnpj" : "cpf",
                        )
                      : type === "PHONE"
                        ? formatPhoneInput(e.target.value)
                        : e.target.value,
                  )
                }
                type={type === "EMAIL" ? "email" : "text"}
                inputMode={["CPF", "PHONE"].includes(type) ? "numeric" : "text"}
                placeholder={
                  type === "CPF"
                    ? "000.000.000-00"
                    : type === "CNPJ"
                      ? "00.000.000/0000-00"
                      : type === "PHONE"
                        ? "Celular com DDD"
                        : type === "EMAIL"
                          ? "seu@email.com"
                          : "Cole sua chave aleatória"
                }
                required
                maxLength={
                  type === "CPF"
                    ? 14
                    : type === "CNPJ"
                      ? 18
                      : type === "PHONE"
                        ? 24
                        : type === "EVP"
                          ? 36
                          : 254
                }
                autoComplete="off"
                aria-describedby={sandbox ? "sandbox-pix-notice" : undefined}
              />
            </label>
            <label>
              Confirme sua senha de acesso
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                maxLength={200}
                autoComplete="current-password"
                placeholder="Sua senha do Agenbarber"
              />
            </label>
          </fieldset>
          <p className={styles.security}>
            <ShieldCheck size={17} />A chave é protegida no servidor. Este
            cadastro não transfere dinheiro.
          </p>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={styles.dialogActions}>
            <button
              type="button"
              className={styles.secondary}
              disabled={busy}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button className={styles.primary} disabled={busy}>
              {busy ? (
                <LoaderCircle size={18} className={styles.spin} />
              ) : (
                <Check size={18} />
              )}
              {busy ? "Conferindo titular…" : "Conferir e salvar chave"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
