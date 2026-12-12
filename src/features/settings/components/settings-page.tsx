"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { Empty } from "@/components/ui/empty-state";
import { api } from "@/lib/api";
import { date } from "@/lib/format";
import { Check, ShieldCheck, Wallet } from "lucide-react";
import { PlatformPaymentsSettings } from "@/features/payment-activation/components/platform-payments-settings";
export function SettingsPage() {
  const { me, data, setToast, busy, pix, setPix, action, refresh } =
    usePlatform();
  if (!me) return null;
  return (
    <div className="settings-grid">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Seu Pix de recebimento</h2>
            <p>Estes dados serão apresentados às barbearias.</p>
          </div>
          <Wallet size={23} />
        </div>
        <form
          className="settings-form"
          onSubmit={(e) => {
            e.preventDefault();
            void action(async () => {
              await api("/settings", "PUT", {
                pixKey: pix.pixKey || "",
                pixName: pix.pixName || "",
                pixBank: pix.pixBank || "",
              });
              await refresh();
              setToast("Dados do Pix salvos.");
            });
          }}
        >
          <label>
            Chave Pix
            <input
              required
              maxLength={200}
              value={pix.pixKey || ""}
              onChange={(e) => setPix({ ...pix, pixKey: e.target.value })}
              placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"
            />
          </label>
          <label>
            Nome do favorecido
            <input
              required
              maxLength={200}
              value={pix.pixName || ""}
              onChange={(e) => setPix({ ...pix, pixName: e.target.value })}
            />
          </label>
          <label>
            Banco ou instituição
            <input
              required
              maxLength={200}
              value={pix.pixBank || ""}
              onChange={(e) => setPix({ ...pix, pixBank: e.target.value })}
            />
          </label>
          <div className="info-box">
            <ShieldCheck size={20} />
            <p>
              O Pix é conferido manualmente. Informar um pagamento não libera a
              assinatura automaticamente.
            </p>
          </div>
          <button className="primary" disabled={busy}>
            Salvar dados <Check size={17} />
          </button>
        </form>
      </section>
      <section className="panel plan-detail">
        <span className="eyebrow">ASSINATURA MENSAL</span>
        <h2>Essencial</h2>
        <strong className="big-price">
          R$ 50<span>/mês</span>
        </strong>
        <p>Por barbearia, com renovação mensal e aprovação manual.</p>
        <hr />
        <p>
          <Check size={17} /> Um mês a cada pagamento confirmado
        </p>
        <p>
          <Check size={17} /> Renovação antecipada preserva a validade
        </p>
        <p>
          <Check size={17} /> Histórico de decisões do administrador
        </p>
      </section>
      <PlatformPaymentsSettings />
      <section className="panel audit">
        <div className="panel-heading">
          <div>
            <h2>Atividade recente</h2>
            <p>Registro das ações administrativas.</p>
          </div>
        </div>
        {data?.audit.length ? (
          data.audit.map((a) => (
            <div className="audit-row" key={a.id}>
              <ShieldCheck size={17} />
              <div>
                <strong>{a.action}</strong>
                <small>
                  {a.name} · {date(a.created_at)}
                </small>
              </div>
            </div>
          ))
        ) : (
          <Empty text="As ações realizadas aparecerão aqui." />
        )}
      </section>
    </div>
  );
}
