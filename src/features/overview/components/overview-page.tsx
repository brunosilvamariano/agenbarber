"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { Stat } from "@/components/ui/stat-card";
import { PaymentList } from "@/features/payments/components/payment-list";
import { ShopTable } from "@/features/shops/components/shop-table";
import { money } from "@/lib/format";
import type { Payment, Shop } from "@/types/platform";
import {
  ArrowRight,
  Check,
  Clock3,
  Scissors,
  ShieldCheck,
  Store,
  Users,
  Wallet,
} from "lucide-react";
export function OverviewPage() {
  const { me, setPage, shops, pending, active, approved } = usePlatform();
  if (!me) return null;
  const shopTable = (list: Shop[]) => <ShopTable shops={list} />;
  const paymentList = (list: Payment[]) => <PaymentList payments={list} />;
  return (
    <>
      <section className="stats" aria-label="Resumo da plataforma">
        <Stat
          title="Barbearias cadastradas"
          value={String(shops.length)}
          icon={<Store size={20} />}
          foot="Negócios que chegaram até aqui"
        />
        <Stat
          title="Assinaturas ativas"
          value={String(active.length)}
          icon={<Users size={20} />}
          foot="Com acesso liberado"
        />
        <Stat
          title="Pagamentos em análise"
          value={String(pending.length)}
          icon={<Clock3 size={20} />}
          foot={
            pending.length
              ? "Precisam da sua conferência"
              : "Tudo em dia por enquanto"
          }
          accent
        />
        <Stat
          title="Recebimentos confirmados"
          value={money(approved.reduce((n, p) => n + p.amount, 0))}
          icon={<Wallet size={20} />}
          foot="Total histórico · confirmação manual"
        />
      </section>
      <section className="hero-banner">
        <div>
          <span className="eyebrow light">GESTÃO SEM COMPLICAÇÃO</span>
          <h2>
            Seu próximo passo:
            <br />
            {!me.settings.pixKey
              ? "prepare seu recebimento."
              : pending.length
                ? "confira os pagamentos."
                : "faça novas conexões."}
          </h2>
          <p>
            {!me.settings.pixKey
              ? "Cadastre sua chave Pix para que as barbearias possam pagar a assinatura."
              : "Consulte os pagamentos informados e mantenha as assinaturas atualizadas."}
          </p>
          <button
            className="light-button"
            onClick={() =>
              setPage(!me.settings.pixKey ? "settings" : "payments")
            }
          >
            {!me.settings.pixKey
              ? "Configurar meu Pix"
              : "Acompanhar pagamentos"}
            <ArrowRight size={17} />
          </button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-orbit" />
          <Scissors size={110} strokeWidth={1} />
          <span className="art-tag">
            <Check size={16} /> Tudo sob seu controle
          </span>
        </div>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>
              Pagamentos para conferir{" "}
              <span className="number-tag">{pending.length}</span>
            </h2>
            <p>Confira o recebimento na sua conta antes de liberar o acesso.</p>
          </div>
          <button className="text-button" onClick={() => setPage("payments")}>
            Ver todos <ArrowRight size={15} />
          </button>
        </div>
        {paymentList(pending.slice(0, 4))}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Barbearias recentes</h2>
            <p>Últimos cadastros recebidos pela plataforma.</p>
          </div>
          <button className="text-button" onClick={() => setPage("shops")}>
            Ver todas <ArrowRight size={15} />
          </button>
        </div>
        {shopTable(shops.slice(0, 5))}
      </section>
      <div className="bottom-note">
        <ShieldCheck size={16} /> Liberações manuais, decisões registradas e
        dados separados por barbearia.
      </div>
    </>
  );
}
