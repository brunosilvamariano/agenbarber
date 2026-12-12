import type { ReactNode } from "react";
import { Scissors, MessageCircle, LockKeyhole, UserRound } from "lucide-react";
import Link from "next/link";
import type { BookingShop } from "@/types/booking";
import { publicBookingPath } from "@/lib/routes";
import styles from "../styles/booking.module.css";

export function BookingShell({
  shop,
  children,
}: {
  shop: BookingShop;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link
          href={publicBookingPath(shop.slug)}
          className={styles.identity}
          aria-label={`${shop.name} — agendamentos`}
        >
          <span className={styles.logo}>
            {shop.logo_url ? (
              <img src={shop.logo_url} alt="" width={52} height={52} />
            ) : (
              <Scissors size={26} strokeWidth={1.6} />
            )}
          </span>
          <span>
            <strong>{shop.name}</strong>
            <small>Agendamento online</small>
          </span>
        </Link>
        <div className={styles.headerActions}>
          <Link
            className={styles.contactButton}
            href={`/agenbarber/${shop.slug}/cliente`}
          >
            <UserRound size={18} />
            <span>Minha área</span>
          </Link>
          {shop.contact_url && (
            <a
              className={styles.contactButton}
              href={shop.contact_url}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={18} />
              <span>Fale com a barbearia</span>
            </a>
          )}
        </div>
      </header>
      <main className={styles.main} id="main-content">
        {children}
      </main>
      <footer className={styles.footer}>
        <span>
          Agendamento por <strong>agenbarber.</strong>
        </span>
        <Link href="/entrar">
          <LockKeyhole size={14} /> Acesso da equipe
        </Link>
      </footer>
    </div>
  );
}
