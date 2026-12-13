"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { brand } from "@/config/brand";
import { ReviewDialog } from "@/features/payments/components/review-dialog";
import { Check, ChevronRight, Menu, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { DashboardSidebar } from "./dashboard-sidebar";
import { ReminderAlert } from "@/features/reminders/components/reminder-alert";

export function DashboardShell({ children }: { children: ReactNode }) {
  const { me, ready, isAdmin, page, error, toast, mobile, setMobile } =
    usePlatform();
  if (!ready || !me)
    return (
      <main className="loading" role="status">
        <span className="eyebrow">{brand.name}</span>
        <p>Preparando seu espaço…</p>
      </main>
    );
  const labels: Record<string, string> = {
    plans: "Planos para clientes",
    finance: "Recebimentos",
    agenda: "Agenda",
    reminders: "Lembretes",
    services: "Serviços",
    barbers: "Profissionais",
    clients: "Clientes",
    profile: "Minha barbearia",
    overview: isAdmin ? "Visão geral" : "Meu espaço",
    shops: "Barbearias",
    payments: isAdmin ? "Pagamentos" : "Meus pagamentos",
    settings: "Configurações",
    subscription: "Minha assinatura",
  };
  const headings: Record<string, string> = {
    plans: "Um plano para cada rotina.",
    finance: "Seu financeiro, bem cuidado.",
    agenda: "Agenda de atendimentos",
    reminders: "Pequenos cuidados, grandes encontros.",
    services: "Serviços",
    barbers: "Profissionais",
    clients: "Clientes",
    profile: "Minha barbearia",
    overview: isAdmin
      ? "Seu negócio, em perspectiva."
      : `Seu espaço. Seu estilo.`,
    shops: "Barbearias cadastradas.",
    payments: isAdmin ? "Recebimentos em dia." : "Seu histórico, com clareza.",
    settings: "Tudo no seu lugar.",
    subscription: "Seu plano, sem complicação.",
  };
  const descriptions: Record<string, string> = {
    plans:
      "Defina os serviços, os dias e a mensalidade dos planos dos seus clientes.",
    finance:
      "Confira pagamentos, cuide do seu Pix e acompanhe seus recebimentos.",
    agenda: "Organize os atendimentos e acompanhe o ritmo do seu dia.",
    reminders: "Prepare os lembretes dos seus clientes e acompanhe cada envio.",
    services: "Cuide dos preços, da duração e dos detalhes do seu catálogo.",
    barbers:
      "Organize sua equipe, os serviços e a disponibilidade de cada profissional.",
    clients:
      "Mantenha os contatos e o histórico de quem confia no seu trabalho.",
    profile: "Personalize a identidade e os dados do seu negócio.",
    overview: isAdmin
      ? "Uma visão dos cadastros, assinaturas e pagamentos da sua plataforma."
      : `Bem-vindo à gestão da ${me.shop?.name}.`,
    shops: "Consulte os cadastros e acompanhe a situação de cada assinatura.",
    payments: isAdmin
      ? "Confira os pagamentos e acompanhe as renovações."
      : "Consulte os pagamentos e acompanhe suas renovações.",
    settings: "Configure seu recebimento e acompanhe as alterações.",
    subscription: "Acompanhe sua validade e cuide da sua próxima renovação.",
  };
  return (
    <div className="app-shell">
      <DashboardSidebar />
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu"
              aria-label="Abrir menu"
              aria-expanded={mobile}
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={22} />
            </button>
            <span>{isAdmin ? "Administração" : me.shop?.name}</span>
            <ChevronRight size={12} />
            <strong>{labels[page]}</strong>
          </div>
          <div className="topbar-actions">
            {!isAdmin && me.shop && <ReminderAlert slug={me.shop.slug} />}
            <span className="secure">
              <ShieldCheck size={15} strokeWidth={1.4} />
              {isAdmin ? "Painel do proprietário" : "Acesso pessoal"}
            </span>
          </div>
        </header>
        <main className="content" id="main-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {isAdmin
                  ? "AGENBARBER · ADMINISTRAÇÃO"
                  : me.shop?.name.toUpperCase()}
              </span>
              <h1>{headings[page]}</h1>
              <p>{descriptions[page]}</p>
            </div>
            <time
              className="heading-date"
              dateTime={new Date().toISOString().slice(0, 10)}
            >
              {new Date().toLocaleDateString("pt-BR", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "America/Sao_Paulo",
              })}
            </time>
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {children}
        </main>
        <footer className="dashboard-footer">
          <strong>
            {brand.name}
            <span>.</span>
          </strong>
          <span>{isAdmin ? "Administração da plataforma" : me.shop?.name}</span>
          <span>Gestão com personalidade.</span>
        </footer>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
      {isAdmin && <ReviewDialog />}
    </div>
  );
}
