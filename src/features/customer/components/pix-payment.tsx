"use client";
import { useEffect, useState } from "react";
import { X, Copy, Check, ExternalLink } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import type { CustomerCharge } from "@/types/customer";
import styles from "../styles/customer.module.css";
export function PixPayment({
  slug,
  charge,
  onClose,
}: {
  slug: string;
  charge: CustomerCharge;
  onClose: () => void;
}) {
  const [pix, setPix] = useState<{
      payload: string;
      encoded_image: string;
      expiration_date: string;
    } | null>(null),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    api<{ payload: string; encoded_image: string; expiration_date: string }>(
      `/customer/${slug}/charges/${charge.id}/pix`,
    )
      .then((data) => {
        if (alive) setPix(data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [slug, charge.id]);
  return (
    <Modal labelledBy="pix-payment-title" onClose={onClose}>
      <button className="modal-close" aria-label="Fechar Pix" onClick={onClose}>
        <X size={20} />
      </button>
      <span className="eyebrow">PIX ASAAS</span>
      <h2 id="pix-payment-title">Pague no seu tempo.</h2>
      <p className={styles.description}>
        Valor da cobrança: <strong>{money(charge.amount_cents)}</strong>
      </p>
      {charge.environment === "sandbox" && (
        <p className={styles.notice}>
          QR Code de testes. Não use seu banco para pagar.
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {!pix && !error && <p role="status">Preparando QR Code…</p>}
      {pix && (
        <div className={styles.pix}>
          <img
            src={`data:image/png;base64,${pix.encoded_image}`}
            alt="QR Code Pix da cobrança Asaas"
            width={240}
            height={240}
          />
          <p>
            Confira no aplicativo do banco o valor e o nome do recebedor antes
            de confirmar.
          </p>
          <button
            className={styles.primary}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(pix.payload);
                setCopied(true);
              } catch {
                setError(
                  "Não foi possível copiar. Use o QR Code ou a fatura Asaas.",
                );
              }
            }}
          >
            {copied ? <Check size={17} /> : <Copy size={17} />}{" "}
            {copied ? "Código copiado" : "Copiar Pix"}
          </button>
          <small>
            O pagamento será confirmado após a atualização do Asaas.
          </small>
        </div>
      )}
      {charge.invoice_url && (
        <a
          href={charge.invoice_url}
          className={styles.secondary}
          target="_blank"
          rel="noreferrer"
        >
          <ExternalLink size={16} />
          Abrir fatura Asaas
        </a>
      )}
    </Modal>
  );
}
