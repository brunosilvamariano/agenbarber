"use client";
import { paymentMethodLabels } from "@/lib/manual-payments.mjs";

import { ManualReviewDialog } from "@/features/receivings/components/manual-review-dialog";
import { useState } from "react";
import { useBusiness } from "@/features/business/components/business-provider";
import { Modal } from "@/components/ui/modal";
import { dateLabel, displayPhone, statusLabels } from "@/lib/calendar";
import { money } from "@/lib/format";
import type { Appointment, AppointmentStatus } from "@/types/business";
import {
  X,
  Clock3,
  UserRound,
  Scissors,
  CalendarDays,
  ArrowUpRight,
  Check,
} from "lucide-react";
export function AppointmentDetails({
  appointment,
  onClose,
  onEdit,
  onSaved,
}: {
  appointment: Appointment;
  onClose: () => void;
  onEdit: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const { mutate, busy, canManage } = useBusiness();
  const [error, setError] = useState("");
  const [receiving, setReceiving] = useState(false);
  const ended = ["completed", "cancelled", "no_show"].includes(
    appointment.status,
  );
  async function change(status: AppointmentStatus) {
    if (
      status === "cancelled" &&
      !confirm(
        appointment.payment_status === "paid"
          ? "Este atendimento tem pagamento confirmado. Cancelar o horário não faz estorno automático; combine a devolução e confira o recebimento. Deseja cancelar o agendamento?"
          : "Cancelar este agendamento e liberar o horário?",
      )
    )
      return;
    setError("");
    try {
      await mutate(
        `/business/appointments/${appointment.id}`,
        "PATCH",
        { status, version: appointment.version },
        status === "completed"
          ? "Atendimento concluído."
          : "Situação do atendimento atualizada.",
      );
      await onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (receiving)
    return (
      <ManualReviewDialog
        target={{
          visit: {
            id: appointment.id,
            customer_name: appointment.client_name,
            starts_at: appointment.starts_at,
            payment_method: appointment.payment_method,
            outstanding_cents: appointment.outstanding_cents,
          },
        }}
        onClose={() => setReceiving(false)}
        onDone={async () => {
          await onSaved();
          onClose();
        }}
      />
    );
  return (
    <Modal
      labelledBy="appointment-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <button
        className="modal-close"
        onClick={onClose}
        disabled={busy}
        aria-label="Fechar atendimento"
      >
        <X size={20} />
      </button>
      <span className="eyebrow">CUIDADO COM HORA MARCADA</span>
      <h2 id="appointment-title">{appointment.client_name}</h2>
      <p>{displayPhone(appointment.client_phone)}</p>
      {appointment.source === "online" && (
        <p className="operations-form-note">
          Agendamento recebido pela página do cliente.
        </p>
      )}
      <span className={`appointment-status ${appointment.status}`}>
        {statusLabels[appointment.status]}
      </span>
      <dl className="appointment-detail-grid">
        <div>
          <dt>
            <CalendarDays size={15} /> Dia
          </dt>
          <dd>
            {dateLabel(appointment.starts_at.slice(0, 10), {
              weekday: "short",
              day: "2-digit",
              month: "long",
            })}
          </dd>
        </div>
        <div>
          <dt>
            <Clock3 size={15} /> Horário
          </dt>
          <dd>
            {appointment.starts_at.slice(11)} às {appointment.ends_at.slice(11)}
          </dd>
        </div>
        <div>
          <dt>
            <UserRound size={15} /> Profissional
          </dt>
          <dd>{appointment.barber_name}</dd>
        </div>
        <div>
          <dt>
            <Scissors size={15} /> Duração
          </dt>
          <dd>{appointment.duration} minutos</dd>
        </div>
      </dl>
      <div className="appointment-service-summary">
        {appointment.services.map((service) => (
          <div key={service.service_id}>
            <span>{service.name}</span>
            <strong>{money(service.price_cents)}</strong>
          </div>
        ))}
        <div>
          <strong>Total dos serviços</strong>
          <strong>{money(appointment.total_cents)}</strong>
        </div>
      </div>
      {canManage &&
        appointment.outstanding_cents > 0 &&
        !["cancelled", "no_show"].includes(appointment.status) && (
          <button className="button primary" onClick={() => setReceiving(true)}>
            Registrar recebimento
          </button>
        )}
      <div className="appointment-payment-summary">
        <p>
          {paymentMethodLabels[appointment.payment_method] ||
            "Pagar na barbearia"}
        </p>
        <strong>
          {appointment.payment_status === "paid"
            ? "Pagamento confirmado"
            : appointment.payment_status === "plan"
              ? `Incluído no ${appointment.plan_name}`
              : appointment.payment_status === "attention"
                ? "Pagamento precisa de conferência"
                : "Pagamento do atendimento"}
        </strong>
        {appointment.plan_discount_cents > 0 && (
          <p>
            {appointment.plan_name}: {money(appointment.plan_discount_cents)}{" "}
            incluídos.
          </p>
        )}
        <p>
          {appointment.outstanding_cents > 0
            ? `A receber: ${money(appointment.outstanding_cents)}`
            : "Sem valor pendente."}
        </p>
      </div>
      {appointment.notes && <blockquote>{appointment.notes}</blockquote>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {canManage && !ended && (
        <div className="appointment-actions">
          {appointment.status === "scheduled" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => void change("confirmed")}
            >
              <Check size={15} /> Confirmar presença
            </button>
          )}
          {["scheduled", "confirmed"].includes(appointment.status) && (
            <>
              <button
                className="primary"
                disabled={busy}
                onClick={() => void change("in_progress")}
              >
                Iniciar atendimento
              </button>
              <button className="secondary" disabled={busy} onClick={onEdit}>
                Reagendar <ArrowUpRight size={14} />
              </button>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => void change("no_show")}
              >
                Não compareceu
              </button>
            </>
          )}
          {appointment.status === "in_progress" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => void change("completed")}
            >
              <Check size={15} /> Concluir atendimento
            </button>
          )}
          <button
            className="appointment-cancel"
            disabled={busy}
            onClick={() => void change("cancelled")}
          >
            Cancelar agendamento
          </button>
        </div>
      )}
    </Modal>
  );
}
