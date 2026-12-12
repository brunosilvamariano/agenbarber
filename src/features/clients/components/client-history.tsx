"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { dateLabel, statusLabels } from "@/lib/calendar";
import type { Client, HistoryAppointment } from "@/types/business";
import { X, CalendarDays } from "lucide-react";
export function ClientHistory({
  client,
  onClose,
}: {
  client: Client;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<HistoryAppointment[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    api<HistoryAppointment[]>(`/business/clients/${client.id}`)
      .then((data) => {
        if (alive) setRows(data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [client.id]);
  return (
    <Modal labelledBy="history-title" onClose={onClose}>
      <button
        className="modal-close"
        onClick={onClose}
        aria-label="Fechar histórico"
      >
        <X size={20} />
      </button>
      <span className="eyebrow">CADA VISITA CONTA</span>
      <h2 id="history-title">A história de {client.name.split(" ")[0]}.</h2>
      <p>Histórico de atendimentos no seu espaço.</p>
      {loading && <p role="status">Buscando os detalhes…</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="client-history">
        {rows.map((item) => (
          <article key={item.id}>
            <span className="operations-icon">
              <CalendarDays size={19} />
            </span>
            <div>
              <strong>
                {item.services.map((service) => service.name).join(" + ")}
              </strong>
              <p>
                {dateLabel(item.starts_at.slice(0, 10), {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}{" "}
                · {item.starts_at.slice(11)} · {item.barber_name}
              </p>
              <span className={`appointment-status ${item.status}`}>
                {statusLabels[item.status]}
              </span>
            </div>
            <strong>{money(item.total_cents)}</strong>
          </article>
        ))}
      </div>
      {!loading && !rows.length && !error && (
        <div className="operations-empty-inline">
          O primeiro atendimento será o começo dessa história.
        </div>
      )}
      {client.notes && (
        <div className="client-notes">
          <span className="eyebrow">OBSERVAÇÕES INTERNAS</span>
          <p>{client.notes}</p>
        </div>
      )}
    </Modal>
  );
}
