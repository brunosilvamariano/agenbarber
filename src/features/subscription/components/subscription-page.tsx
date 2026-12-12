"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { Badge } from "@/components/ui/badge";
import { Empty } from "@/components/ui/empty-state";
import { PaymentList } from "@/features/payments/components/payment-list";
import { api } from "@/lib/api";
import { date } from "@/lib/format";
import type { Payment } from "@/types/platform";
import {
  ArrowRight,
  CalendarDays,
  CircleHelp,
  Copy,
  Wallet,
} from "lucide-react";
export function SubscriptionPage() {
  const {
    me,
    setToast,
    busy,
    note,
    setNote,
    action,
    refresh,
    payments,
    pending,
  } = usePlatform();
  if (!me) return null;
  const paymentList = (list: Payment[]) => <PaymentList payments={list} />;
  return (
    <>
      <section className="owner-grid">
        <section className="panel subscription">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">SUA ASSINATURA</span>
              <h2>{me.shop?.name}</h2>
            </div>
            <Badge status={me.shop?.status || "pending"} />
          </div>
          <div className="owner-price">
            R$ 50<span> / mês</span>
          </div>
          <p>Seu plano Essencial · renovação mensal</p>
          <div className="validity">
            <CalendarDays size={20} />
            <div>
              <small>Validade do acesso</small>
              <strong>{date(me.shop?.expires_at || null)}</strong>
            </div>
          </div>
          <div className="info-box">
            <CircleHelp size={20} />
            <p>
              {me.shop?.status === "active"
                ? "Sua assinatura está em dia. Você pode acompanhar sua validade e renovar por aqui."
                : pending.length
                  ? "Seu pagamento está em conferência. Assim que confirmado, sua nova validade aparecerá aqui."
                  : "Ative sua assinatura com Pix. Após a conferência, sua validade será atualizada aqui."}
            </p>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Renovar com Pix</h2>
              <p>Faça o Pix de R$ 50 e informe seu pagamento.</p>
            </div>
            <Wallet size={24} />
          </div>
          <div className="settings-form">
            {me.settings.pixKey ? (
              <>
                <label>
                  Chave Pix
                  <div className="copy-field">
                    <input readOnly value={me.settings.pixKey} />
                    <button
                      aria-label="Copiar chave Pix"
                      onClick={() =>
                        void action(async () => {
                          await navigator.clipboard.writeText(
                            me.settings.pixKey!,
                          );
                          setToast("Chave Pix copiada.");
                        })
                      }
                    >
                      <Copy size={18} />
                    </button>
                  </div>
                </label>
                <dl className="pix-details">
                  <div>
                    <dt>Favorecido</dt>
                    <dd>{me.settings.pixName}</dd>
                  </div>
                  <div>
                    <dt>Instituição</dt>
                    <dd>{me.settings.pixBank}</dd>
                  </div>
                  <div>
                    <dt>Valor da mensalidade</dt>
                    <dd>R$ 50,00</dd>
                  </div>
                </dl>
                <label>
                  Observação para conferência (opcional)
                  <textarea
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ex.: pago hoje às 14h, em nome de João Silva"
                  />
                </label>
                <button
                  className="primary full"
                  disabled={busy || pending.length > 0}
                  onClick={() =>
                    void action(async () => {
                      await api("/payments", "POST", { note });
                      await refresh();
                      setNote("");
                      setToast(
                        "Pagamento informado. Você pode acompanhar a confirmação por aqui.",
                      );
                    })
                  }
                >
                  {pending.length
                    ? "Pagamento em análise"
                    : "Já fiz o Pix · informar pagamento"}
                  <ArrowRight size={17} />
                </button>
                <small className="help-text">
                  Confira o favorecido no aplicativo do banco. O aviso não
                  confirma o pagamento.
                </small>
              </>
            ) : (
              <Empty
                title="Seus dados de pagamento estarão aqui."
                text="Estamos preparando suas instruções de pagamento. Volte em breve para conferir."
              />
            )}
          </div>
        </section>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Últimos pagamentos</h2>
            <p>Transparência em cada renovação.</p>
          </div>
        </div>
        {paymentList(payments.slice(0, 5))}
      </section>
    </>
  );
}
