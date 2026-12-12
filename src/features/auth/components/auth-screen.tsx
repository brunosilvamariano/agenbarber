"use client";

import { usePlatform } from "@/components/providers/platform-provider";
import { ArrowRight, Check, LockKeyhole, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { brand } from "@/config/brand";
import { AuthEditorial } from "./auth-editorial";
import { AuthForm } from "./auth-form";
import styles from "../styles/auth.module.css";
import { publicBookingPath } from "@/lib/routes";

export function AuthScreen() {
  const {
    me,
    ready,
    setup,
    register,
    setError,
    setPage,
    action,
    logout,
    busy,
    error,
  } = usePlatform();
  const isRegister = register && !setup;

  return (
    <div className={styles.shell}>
      <AuthEditorial />
      <div className={styles.access}>
        <header className={styles.accessHeader}>
          <div className={styles.mobileBrand}>
            <BrandMark />
          </div>
          <span className={styles.headerCaption}>
            UM NOVO OLHAR PARA SUA GESTÃO
          </span>
          {ready && !setup && !me && (
            <nav className={styles.switcher} aria-label="Acesso à plataforma">
              <Link
                href="/entrar"
                aria-current={!register ? "page" : undefined}
                onClick={() => setError("")}
              >
                Entrar
              </Link>
              <Link
                href="/cadastro"
                aria-current={register ? "page" : undefined}
                onClick={() => setError("")}
              >
                Criar conta
              </Link>
            </nav>
          )}
          {ready && setup && (
            <span className={styles.firstAccess}>
              <span /> PRIMEIRO ACESSO
            </span>
          )}
        </header>
        <main className={styles.main} id="main-content">
          {!ready ? (
            <div className={styles.skeleton} role="status">
              <span className={styles.eyebrow}>PREPARANDO SEU ESPAÇO</span>
              <div />
              <div />
              <div />
              <p>Um instante. Estamos preparando tudo para você.</p>
            </div>
          ) : me ? (
            <section className={styles.connected}>
              <span className={styles.connectedIcon}>
                <Check size={26} />
              </span>
              <span className={styles.eyebrow}>ACESSO DA BARBEARIA</span>
              <h1>
                Bom ter você
                <br />
                de volta.
              </h1>
              <p>
                Você está conectado como {me.user.name}. Continue para o seu
                painel de gestão.
              </p>
              <button
                className={styles.submit}
                onClick={() => setPage("overview")}
              >
                <span>Acessar meu painel</span>
                <ArrowRight size={19} />
              </button>
              <button
                className={styles.switchAccount}
                disabled={busy}
                onClick={() => void action(logout)}
              >
                Entrar com outra conta
              </button>
              {me.shop && (
                <Link
                  className={styles.customerLink}
                  href={publicBookingPath(me.shop.slug)}
                >
                  Quero agendar como cliente <ArrowRight size={16} />
                </Link>
              )}
              {error && (
                <p className={styles.formError} role="alert">
                  {error}
                </p>
              )}
            </section>
          ) : (
            <div className={styles.formContent}>
              <div className={styles.introduction}>
                <span className={styles.eyebrow}>
                  {setup
                    ? "UM BOM COMEÇO FAZ A DIFERENÇA"
                    : isRegister
                      ? "DÊ O PRÓXIMO PASSO"
                      : "SEU ESPAÇO ESTÁ AQUI"}
                </span>
                <h1>
                  {setup ? (
                    <>
                      Seu próximo capítulo
                      <br />
                      começa aqui.
                    </>
                  ) : isRegister ? (
                    <>
                      Mais cuidado com
                      <br />o seu negócio.
                    </>
                  ) : (
                    <>
                      Bom ter você
                      <br />
                      de volta.
                    </>
                  )}
                </h1>
                <p>
                  {setup
                    ? "Crie seu acesso de administrador e dê o primeiro passo na sua plataforma."
                    : isRegister
                      ? "Crie sua conta e traga uma nova rotina para a sua barbearia."
                      : "Entre para acompanhar sua barbearia e cuidar de cada detalhe."}
                </p>
              </div>
              <AuthForm />
              {!setup && (
                <p className={styles.alternate}>
                  {isRegister
                    ? `Já faz parte da ${brand.name}?`
                    : "Sua barbearia ainda não está aqui?"}{" "}
                  <Link
                    href={isRegister ? "/entrar" : "/cadastro"}
                    onClick={() => setError("")}
                  >
                    {isRegister
                      ? "Entre na sua conta"
                      : "Conheça seu novo espaço"}
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </p>
              )}
              {isRegister && (
                <div className={styles.planNote}>
                  <span className={styles.planIcon}>
                    <ShieldCheck
                      size={19}
                      strokeWidth={1.4}
                      aria-hidden="true"
                    />
                  </span>
                  <div>
                    <strong>
                      Seu plano por <b>R$ 50</b>
                      <span>/mês</span>
                    </strong>
                    <p>Por barbearia · Pix com ativação após conferência.</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
        <footer className={styles.accessFooter}>
          <span>
            <LockKeyhole size={13} strokeWidth={1.5} aria-hidden="true" /> Seu
            acesso é pessoal e protegido.
          </span>
          <span>
            {brand.name.toUpperCase()} © {new Date().getFullYear()}
          </span>
        </footer>
      </div>
    </div>
  );
}
