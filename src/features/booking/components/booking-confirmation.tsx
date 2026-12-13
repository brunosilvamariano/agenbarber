"use client";
import { paymentMethodLabels } from "@/lib/manual-payments.mjs";
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  Clock3,
  MessageCircle,
  Scissors,
  UserRound,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import type { BookingReceipt } from "@/types/booking";
import { money } from "@/lib/format";
import { dateLabel, statusLabels } from "@/lib/calendar";
import { publicBookingPath } from "@/lib/routes";
import { BookingShell } from "./booking-shell";
import styles from "../styles/booking.module.css";
export function BookingConfirmation({
  receipt,
  token,
}: {
  receipt: BookingReceipt;
  token: string;
}) {
  const cancelled = ["cancelled", "no_show"].includes(receipt.status),
    completed = receipt.status === "completed";
  return (
    <BookingShell shop={receipt.shop}>
      <section className={styles.confirmation}>
        <span
          className={`${styles.confirmationIcon} ${cancelled ? styles.cancelled : ""}`}
        >
          {cancelled ? (
            <XCircle size={34} />
          ) : completed ? (
            <Check size={34} />
          ) : (
            <CalendarCheck2 size={34} />
          )}
        </span>
        <span className={styles.eyebrow}>
          {cancelled
            ? "ATENDIMENTO ENCERRADO"
            : completed
              ? "ATÉ A PRÓXIMA"
              : "TUDO CERTO"}
        </span>
        <h1>
          {cancelled
            ? "Este agendamento foi encerrado."
            : completed
              ? "Obrigado pela visita!"
              : "Seu horário está reservado."}
        </h1>
        <p>
          {cancelled
            ? `Situação: ${statusLabels[receipt.status]}. Fale com a barbearia se precisar de ajuda.`
            : `${receipt.public_name}, a ${receipt.shop.name} espera por você.`}
        </p>
        <div className={styles.receipt}>
          <div className={styles.receiptReference}>
            <span>SEU AGENDAMENTO</span>
            <strong>{receipt.reference}</strong>
          </div>
          <div className={styles.receiptDate}>
            <CalendarDays size={25} />
            <div>
              <strong>
                {dateLabel(receipt.starts_at.slice(0, 10), {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </strong>
              <span>
                {receipt.starts_at.slice(11)} – {receipt.ends_at.slice(11)} ·
                horário de Brasília
              </span>
            </div>
          </div>
          <div className={styles.receiptRow}>
            <UserRound size={18} />
            <span>{receipt.barber_name}</span>
          </div>
          <div className={styles.receiptRow}>
            <Clock3 size={18} />
            <span>{receipt.duration} minutos de atendimento</span>
          </div>
          {receipt.payable_cents > 0 && (
            <p>
              {paymentMethodLabels[receipt.payment_method] ||
                "Pagar na barbearia"}
            </p>
          )}
          <div className={styles.receiptServices}>
            {receipt.services.map((service, i) => (
              <div key={i}>
                <span>
                  <Scissors size={15} />
                  {service.name}
                </span>
                <strong>{money(service.price_cents)}</strong>
              </div>
            ))}
          </div>
          <div className={styles.receiptTotal}>
            <span>Total dos serviços</span>
            <strong>{money(receipt.total_cents)}</strong>
          </div>
          <small>
            WhatsApp informado com final {receipt.phone_suffix} ·{" "}
            {statusLabels[receipt.status]}
          </small>
          <p className={styles.paymentNote}>
            {receipt.payment_status === "paid"
              ? "Pagamento confirmado."
              : receipt.payment_status === "plan"
                ? `Atendimento incluído no ${receipt.plan_name}.`
                : `A pagar: ${money(receipt.outstanding_cents)}. Acesse sua área para consultar as opções de pagamento.`}
          </p>
        </div>
        <p className={styles.confirmationNote}>
          Guarde este link para consultar seu agendamento. Para alterar ou
          cancelar, fale diretamente com a barbearia.
        </p>
        <div className={styles.confirmationActions}>
          <Link
            className={styles.primary}
            href={`/agenbarber/${receipt.shop.slug}/cliente?reserva=${encodeURIComponent(token)}`}
          >
            <UserRound size={18} />
            Meu histórico e pagamento
          </Link>
          {receipt.shop.contact_url && (
            <a
              className={styles.primary}
              href={receipt.shop.contact_url}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={18} />
              Falar com a barbearia
            </a>
          )}
          <Link
            className={styles.secondary}
            href={publicBookingPath(receipt.shop.slug)}
          >
            Fazer outro agendamento
          </Link>
        </div>
      </section>
    </BookingShell>
  );
}
