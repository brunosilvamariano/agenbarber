"use client";
import { BrandMark } from "@/components/brand/brand-mark";
import { usePlatform } from "@/components/providers/platform-provider";
import { dashboardPath, publicBookingPath } from "@/lib/routes";
import {
  CreditCard,
  CalendarDays,
  UsersRound,
  ContactRound,
  LayoutDashboard,
  LogOut,
  Scissors,
  Settings2,
  ShieldCheck,
  Store,
  Wallet,
  X,
  Globe2,
  ExternalLink,
  Crown,
  Bell,
} from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export function DashboardSidebar() {
  const { me, isAdmin, page, mobile, setMobile, pending, action, logout } =
    usePlatform();
  useEffect(() => {
    if (!mobile) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobile(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [mobile, setMobile]);
  if (!me) return null;
  const nav = isAdmin
    ? [
        { id: "overview", label: "Visão geral", icon: LayoutDashboard },
        { id: "shops", label: "Barbearias", icon: Store },
        { id: "payments", label: "Pagamentos", icon: Wallet },
        { id: "settings", label: "Configurações", icon: Settings2 },
      ]
    : [
        { id: "overview", label: "Meu espaço", icon: LayoutDashboard },
        { id: "agenda", label: "Agenda", icon: CalendarDays },
        { id: "reminders", label: "Lembretes", icon: Bell },
        { id: "services", label: "Serviços", icon: Scissors },
        { id: "barbers", label: "Profissionais", icon: UsersRound },
        { id: "clients", label: "Clientes", icon: ContactRound },
        { id: "plans", label: "Planos para clientes", icon: Crown },
        { id: "finance", label: "Recebimentos", icon: Wallet },
        { id: "profile", label: "Minha barbearia", icon: Store },
        { id: "subscription", label: "Minha assinatura", icon: CreditCard },
        { id: "payments", label: "Meus pagamentos", icon: Wallet },
      ];
  const home = dashboardPath(me.user.role, me.shop?.slug);
  return (
    <>
      {mobile && (
        <button
          className="sidebar-scrim"
          aria-label="Fechar navegação"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        className={`sidebar ${mobile ? "open" : ""}`}
        aria-label={
          isAdmin ? "Administração da plataforma" : "Sua área de gestão"
        }
      >
        <div className="sidebar-brand">
          {isAdmin ? (
            <BrandMark light href={home} />
          ) : (
            <Link
              href={home}
              className="shop-brand"
              aria-label={`${me.shop?.name} — início`}
            >
              <span className="shop-brand-logo">
                {me.shop?.logo_url ? (
                  <img src={me.shop.logo_url} width={52} height={52} alt="" />
                ) : (
                  <Scissors size={27} strokeWidth={1.7} />
                )}
              </span>
              <strong>{me.shop?.name}</strong>
            </Link>
          )}
          <button
            className="sidebar-close"
            onClick={() => setMobile(false)}
            aria-label="Fechar menu"
          >
            <X size={20} />
          </button>
        </div>
        {isAdmin && (
          <div className="workspace">
            <span className="workspace-icon">
              {isAdmin ? <ShieldCheck size={19} /> : <Scissors size={19} />}
            </span>
            <div>
              <strong>
                {isAdmin ? "Painel do proprietário" : me.shop?.name}
              </strong>
              <small>
                {isAdmin ? "Administração exclusiva" : "Seu espaço de gestão"}
              </small>
            </div>
          </div>
        )}
        <span className="nav-label">
          {isAdmin ? "ADMINISTRAÇÃO" : "SEU NEGÓCIO"}
        </span>
        <nav className="dashboard-nav" aria-label="Navegação principal">
          {nav.map(({ id, label, icon: Icon }) => (
            <Link
              href={dashboardPath(me.user.role, me.shop?.slug, id)}
              key={id}
              aria-current={page === id ? "page" : undefined}
              onClick={() => setMobile(false)}
            >
              <Icon size={18} strokeWidth={1.5} />
              <span>{label}</span>
              {isAdmin && id === "payments" && pending.length > 0 && (
                <span className="nav-count">{pending.length}</span>
              )}
            </Link>
          ))}
          {!isAdmin && me.shop && (
            <a
              href={publicBookingPath(me.shop.slug)}
              target="_blank"
              rel="noreferrer"
            >
              <Globe2 size={18} strokeWidth={1.5} />
              <span>Página do cliente</span>
              <ExternalLink
                size={13}
                style={{ marginLeft: "auto", width: 14 }}
              />
            </a>
          )}
        </nav>
        <div className="sidebar-bottom">
          {isAdmin && (
            <div className="sidebar-note">
              <span className="eyebrow">ACESSO RESTRITO</span>
              <ShieldCheck size={25} strokeWidth={1} />
              <p>
                Seu controle sobre cadastros,
                <br />
                assinaturas e recebimentos.
              </p>
            </div>
          )}
          <div className="profile">
            <span className="avatar dark">
              {me.user.name.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <strong>{me.user.name}</strong>
              <small>
                {isAdmin ? "Proprietário da plataforma" : "Responsável"}
              </small>
            </div>
            <button
              aria-label="Sair da conta"
              title="Sair da conta"
              onClick={() => void action(logout)}
            >
              <LogOut size={18} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
