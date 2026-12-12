"use client";
import { useEffect, useState } from "react";
import { Copy, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import styles from "../styles/activation.module.css";
type Settings = {
  configured: boolean;
  url: string | null;
  token: string | null;
};
export function TransferSecuritySettings() {
  const [data, setData] = useState<Settings | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    api<Settings>("/admin/payment-platform/transfer-security")
      .then((value) => {
        if (alive) setData(value);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, []);
  async function prepare() {
    setBusy(true);
    setError("");
    try {
      setData(
        await api<Settings>(
          "/admin/payment-platform/transfer-security",
          "POST",
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(
        "Copiado. Utilize somente na configuração de segurança da conta principal Asaas.",
      );
    } catch {
      setError(
        "Não foi possível copiar automaticamente. Selecione e copie o campo.",
      );
    }
  }
  return (
    <div className={styles.recovery}>
      <h3>
        <ShieldCheck size={19} /> Proteção das transferências
      </h3>
      <p className={styles.help}>
        O Agenbarber está preparado para conferir as saídas pela autorização
        externa do Asaas. Somente transferências registradas e confirmadas pelo
        titular, com valor e destino correspondentes, são aprovadas. Operações
        desconhecidas são recusadas.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className={styles.success}>
          {notice}
        </p>
      )}
      {data?.configured ? (
        <>
          <p className={styles.help}>
            Na conta principal Asaas, acesse Integrações → Mecanismos de
            segurança → Autorização de saques por webhook. Informe o endereço
            abaixo, o e-mail de suporte da operação e o token. A configuração da
            conta principal é aplicada às subcontas. Preparar estes dados aqui
            não ativa o recurso no Asaas automaticamente.
          </p>
          <label>
            Endereço de autorização
            <input
              readOnly
              value={data.url || "Configure um APP_URL público com HTTPS"}
            />
          </label>
          <button
            type="button"
            className={styles.secondary}
            disabled={!data.url}
            onClick={() => void copy(data.url!)}
          >
            <Copy size={15} />
            Copiar endereço
          </button>
          <label>
            Token exclusivo da autorização
            <input
              type="password"
              autoComplete="off"
              readOnly
              value={data.token || ""}
            />
          </label>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => void copy(data.token!)}
          >
            <Copy size={15} />
            Copiar token de autorização
          </button>
          <p className={styles.help}>
            Este token é exclusivo desse mecanismo. Não utilize a chave de API
            neste campo. Não habilite validação de estornos ou splits por este
            endereço: o fluxo implementado é de transferências Pix da barbearia.
          </p>
        </>
      ) : (
        <button
          type="button"
          className={styles.secondary}
          disabled={busy}
          onClick={() => void prepare()}
        >
          <ShieldCheck size={16} />
          {busy ? "Preparando…" : "Preparar proteção de transferências"}
        </button>
      )}
    </div>
  );
}
