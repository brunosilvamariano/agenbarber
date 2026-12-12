"use client";
import { Modal } from "@/components/ui/modal";
import { X, Check, LoaderCircle } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
export function EditorModal({
  title,
  eyebrow = "CUIDADO EM CADA DETALHE",
  onClose,
  onSubmit,
  busy,
  error,
  children,
  submitLabel = "Salvar alterações",
}: {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  error: string;
  children: ReactNode;
  submitLabel?: string;
}) {
  return (
    <Modal
      labelledBy="editor-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <button
        className="modal-close"
        onClick={onClose}
        disabled={busy}
        aria-label="Fechar formulário"
      >
        <X size={21} />
      </button>
      <span className="eyebrow">{eyebrow}</span>
      <h2 id="editor-title">{title}</h2>
      <form className="operations-form" onSubmit={onSubmit} aria-busy={busy}>
        <fieldset disabled={busy}>{children}</fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="editor-actions">
          <button
            className="secondary"
            type="button"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? (
              <LoaderCircle size={16} className="operations-spinner" />
            ) : (
              <Check size={16} />
            )}{" "}
            {busy ? "Salvando…" : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
