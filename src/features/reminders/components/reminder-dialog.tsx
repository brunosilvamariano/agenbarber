"use client";
import { Check, ExternalLink, MessageCircle, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { displayPhone } from "@/lib/calendar";
import type { Reminder, ReminderStatus } from "@/types/reminders";
import styles from "../styles/reminders.module.css";

export function ReminderDialog({
  item,
  busy,
  error,
  onClose,
  onHandle,
}: {
  item: Reminder;
  busy: boolean;
  error: string;
  onClose: () => void;
  onHandle: (item: Reminder, status: ReminderStatus) => Promise<void>;
}) {
  return (
    <Modal
      labelledBy="reminder-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className={styles.dialog}>
        <button
          className="modal-close"
          aria-label="Fechar lembrete"
          onClick={onClose}
          disabled={busy}
        >
          <X size={20} />
        </button>
        <span className={styles.dialogIcon}>
          <MessageCircle size={25} />
        </span>
        <span className={styles.eyebrow}>UM TOQUE DE CUIDADO</span>
        <h2 id="reminder-title">Seu lembrete, pronto.</h2>
        <p className={styles.description}>
          Confira a mensagem para <strong>{item.client_name}</strong> e envie
          pelo seu WhatsApp.
        </p>
        <div className={styles.recipient}>
          <MessageCircle size={18} />
          {displayPhone(item.client_phone)}
        </div>
        <div className={styles.message} aria-label="Prévia da mensagem">
          {item.message}
        </div>
        <p className={styles.explanation}>
          O WhatsApp abrirá com a mensagem preenchida. Você confere e toca em
          enviar por lá. Depois, volte e registre o envio aqui.
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          {item.whatsapp_url && (
            <a
              className={styles.primary}
              href={item.whatsapp_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={18} />
              Abrir no WhatsApp
              <ExternalLink size={15} />
            </a>
          )}
          <button
            className={styles.secondary}
            disabled={busy}
            onClick={() => void onHandle(item, "sent")}
          >
            <Check size={18} />
            {busy ? "Salvando…" : "Já enviei"}
          </button>
        </div>
        <small className={styles.footnote}>
          “Já enviei” é um registro manual. A confirmação de entrega e de
          leitura fica no WhatsApp.
        </small>
      </div>
    </Modal>
  );
}
