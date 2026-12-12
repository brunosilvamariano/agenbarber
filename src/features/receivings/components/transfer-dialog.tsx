"use client";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  X,
  LoaderCircle,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { CurrencyField } from "@/components/ui/currency-field";
import { api } from "@/lib/api";
import { parseReaisToCents } from "@/lib/brazilian-formats.mjs";
import { money } from "@/lib/format";
import { pixKeyLabels } from "@/lib/payment-labels";
import type { ShopWallet, WalletTransfer } from "@/types/wallet";
import styles from "../styles/receivings.module.css";

export function TransferDialog({
  wallet,
  onClose,
  onDone,
}: {
  wallet: ShopWallet;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(""),
    [review, setReview] = useState<WalletTransfer | null>(null),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!review) {
        setReview(
          await api<WalletTransfer>("/business/finance/transfers", "POST", {
            amount_cents: parseReaisToCents(amount),
          }),
        );
      } else {
        const result = await api<WalletTransfer>(
          `/business/finance/transfers/${review.id}`,
          "POST",
          { password },
        );
        setPassword("");
        const text =
          result.state === "done"
            ? "Transferência concluída pelo Asaas."
            : result.state === "failed"
              ? "O Asaas não concluiu a transferência. Consulte o histórico."
              : "Solicitação registrada. Acompanhe a confirmação no histórico de transferências.";
        await onDone(text);
        onClose();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const target = review || wallet.destination;
  return (
    <Modal
      labelledBy="transfer-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className={styles.dialog}>
        <button
          className="modal-close"
          aria-label="Fechar transferência"
          disabled={busy}
          onClick={onClose}
        >
          <X size={20} />
        </button>
        <span className={styles.kicker}>DO SEU SALDO PARA O SEU BANCO</span>
        <h2 id="transfer-title">
          {review ? "Confira cada detalhe." : "Quanto deseja transferir?"}
        </h2>
        <p>
          {review ? (
            "Confira o titular e o valor antes de confirmar. A solicitação será enviada ao Asaas uma única vez."
          ) : (
            <>
              Saldo disponível:{" "}
              <strong>{money(wallet.balance_cents || 0)}</strong>
            </>
          )}
        </p>
        {wallet.environment === "sandbox" && (
          <p className={styles.warning}>
            Ambiente de testes. Esta operação não movimenta dinheiro real.
          </p>
        )}
        <div className={styles.target}>
          <span className={styles.targetIcon}>
            <ArrowUpRight size={22} />
          </span>
          <div>
            <strong>{target?.holder_name}</strong>
            <span>{target?.bank_name}</span>
            <small>
              {pixKeyLabels[target?.key_type || ""] || target?.key_type} ·{" "}
              {target?.key_masked}
            </small>
          </div>
        </div>
        <form onSubmit={submit}>
          {review ? (
            <>
              <dl className={styles.review}>
                <div>
                  <dt>Valor solicitado</dt>
                  <dd>{money(review.amount_cents)}</dd>
                </div>
                <div>
                  <dt>Tarifa máxima contratual</dt>
                  <dd>{money(review.estimated_fee_cents)}</dd>
                </div>
                <div>
                  <dt>Líquido estimado</dt>
                  <dd>
                    {money(
                      Math.max(
                        0,
                        review.amount_cents - review.estimated_fee_cents,
                      ),
                    )}
                  </dd>
                </div>
              </dl>
              <p className={styles.help}>
                A franquia de transferências gratuitas pode reduzir a tarifa. O
                valor efetivo será informado no histórico após o processamento.
              </p>
              <label className={styles.password}>
                Sua senha de acesso
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  maxLength={200}
                  disabled={busy}
                  placeholder="Confirme com sua senha do Agenbarber"
                />
              </label>
            </>
          ) : (
            <label className={styles.password}>
              Valor da transferência
              <CurrencyField
                value={amount}
                onChange={setAmount}
                required
                disabled={busy}
                aria-label="Valor da transferência"
              />
            </label>
          )}
          <p className={styles.security}>
            <ShieldCheck size={17} />
            {review
              ? "A confirmação vale por 5 minutos. O processamento e as autorizações seguem as regras do Asaas."
              : "O destino é uma chave conferida do titular da sua conta."}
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
              onClick={() => {
                if (review) {
                  setReview(null);
                  setPassword("");
                  setError("");
                } else onClose();
              }}
            >
              {review ? "Voltar" : "Cancelar"}
            </button>
            <button className={styles.primary} disabled={busy}>
              {busy ? (
                <LoaderCircle className={styles.spin} size={18} />
              ) : (
                <ArrowRight size={18} />
              )}
              {busy
                ? "Aguarde…"
                : review
                  ? wallet.environment === "sandbox"
                    ? "Confirmar transferência de teste"
                    : "Confirmar transferência"
                  : "Revisar transferência"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
