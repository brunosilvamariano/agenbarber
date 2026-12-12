"use client";
import { PhoneField } from "@/components/ui/phone-field";
import { BirthdateField } from "@/components/ui/birthdate-field";
import { useState, type FormEvent } from "react";
import type { Client } from "@/types/business";
import { useBusiness } from "@/features/business/components/business-provider";
import { EditorModal } from "@/features/business/components/editor-modal";
export function ClientEditor({
  client,
  onClose,
  onSaved,
}: {
  client?: Client;
  onClose: () => void;
  onSaved?: (client: Client) => void;
}) {
  const { mutate, busy } = useBusiness();
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const result = await mutate(
        `/business/clients${client ? "/" + client.id : ""}`,
        client ? "PUT" : "POST",
        {
          name: fields.get("name"),
          phone: fields.get("phone"),
          email: fields.get("email"),
          notes: fields.get("notes"),
          birthday: fields.get("birthday") || null,
          active: fields.has("active"),
        },
        client ? "Contato atualizado." : "Cliente adicionado ao seu espaço.",
      );
      onSaved?.(result);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <EditorModal
      title={client ? "Editar cliente" : "Novo cliente"}
      eyebrow="SEUS CLIENTES"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel={client ? "Salvar cliente" : "Cadastrar cliente"}
    >
      <label>
        Nome completo
        <input
          name="name"
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          defaultValue={client?.name}
          placeholder="Como seu cliente se chama?"
          autoFocus
        />
      </label>
      <div className="operations-field-row">
        <label>
          Telefone com DDD
          <PhoneField
            name="phone"
            required
            maxLength={30}
            autoComplete="tel"
            defaultValue={client?.phone}
            placeholder="(11) 99999-9999"
          />
        </label>
        <label>
          <span>
            Aniversário <small className="operations-optional">opcional</small>
          </span>
          <BirthdateField
            name="birthday"
            label="Aniversário do cliente"
            defaultValue={client?.birthday || ""}
          />
        </label>
      </div>
      <label>
        <span>
          E-mail <small className="operations-optional">opcional</small>
        </span>
        <input
          name="email"
          type="email"
          maxLength={254}
          autoComplete="email"
          defaultValue={client?.email}
          placeholder="cliente@exemplo.com"
        />
      </label>
      <label>
        <span>
          Observações internas{" "}
          <small className="operations-optional">opcional</small>
        </span>
        <textarea
          name="notes"
          maxLength={1000}
          defaultValue={client?.notes}
          placeholder="Preferências de corte e detalhes para o próximo atendimento."
        />
      </label>
      <label className="operations-check">
        <input
          type="checkbox"
          name="active"
          defaultChecked={client ? !!client.active : true}
        />
        <span>Disponível para novos agendamentos</span>
      </label>
    </EditorModal>
  );
}
