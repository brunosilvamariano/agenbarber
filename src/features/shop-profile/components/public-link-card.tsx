"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, Globe2 } from "lucide-react";
import { usePlatform } from "@/components/providers/platform-provider";
import { publicBookingPath } from "@/lib/routes";
import styles from "../styles/profile.module.css";
import { useBusiness } from "@/features/business/components/business-provider";
import { dashboardPath } from "@/lib/routes";
import Link from "next/link";
export function PublicLinkCard() {
  const { me, setToast } = usePlatform();
  const { barbers, services, loading } = useBusiness();
  const path = me?.shop ? publicBookingPath(me.shop.slug) : "";
  const [url, setUrl] = useState(path),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (path) setUrl(new URL(path, window.location.origin).toString());
  }, [path]);
  if (!me?.shop) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link de agendamento copiado.");
    } catch {
      input.current?.focus();
      input.current?.select();
      setToast("Selecione e copie o link exibido.");
    }
  }
  return (
    <section className={styles.linkCard} aria-label="Agendamento público">
      <span className={styles.linkIcon}>
        <Globe2 size={25} />
      </span>
      <div className={styles.linkContent}>
        <h2>Seu link para receber agendamentos</h2>
        <p>
          Compartilhe com seus clientes. Eles escolhem o serviço e o horário sem
          precisar de senha.
        </p>
        {!loading &&
          (!barbers.some((b) => b.active) ||
            !services.some((s) => s.active)) && (
            <p className={styles.linkNotice}>
              Para disponibilizar horários, complete o cadastro de{" "}
              <Link
                href={dashboardPath(
                  "owner",
                  me.shop.slug,
                  !services.some((s) => s.active) ? "services" : "barbers",
                )}
              >
                {!services.some((s) => s.active)
                  ? "serviços"
                  : "profissionais e expediente"}
              </Link>
              .
            </p>
          )}
        <div className={styles.linkField}>
          <input
            ref={input}
            value={url}
            readOnly
            aria-label="Link público de agendamento"
            onFocus={(event) => event.currentTarget.select()}
          />
          <button
            type="button"
            onClick={() => void copy()}
            aria-label="Copiar link público"
          >
            <Copy size={17} />
          </button>
        </div>
      </div>
      <a href={path} target="_blank" rel="noreferrer" className="secondary">
        Página do cliente <ExternalLink size={15} />
      </a>
    </section>
  );
}
