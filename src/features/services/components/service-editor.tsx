"use client";
import { useState, type FormEvent } from "react";
import { useBusiness } from "@/features/business/components/business-provider";
import { EditorModal } from "@/features/business/components/editor-modal";
import type { Service } from "@/types/business";
import { SelectField } from "@/components/ui/select-field";
export function ServiceEditor({
  service,
  onClose,
}: {
  service?: Service;
  onClose: () => void;
}) {
  const { mutate, busy } = useBusiness();
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      await mutate(
        `/business/services${service ? "/" + service.id : ""}`,
        service ? "PUT" : "POST",
        {
          name: fields.get("name"),
          description: fields.get("description"),
          category: fields.get("category"),
          price_cents: Math.round(
            Number(String(fields.get("price")).replace(",", ".")) * 100,
          ),
          duration: Number(fields.get("duration")),
          active: fields.has("active"),
        },
        service ? "Serviço atualizado." : "Seu novo serviço está no catálogo.",
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <EditorModal
      title={service ? "Editar serviço" : "Novo serviço"}
      eyebrow="CATÁLOGO DE SERVIÇOS"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel={service ? "Salvar serviço" : "Adicionar serviço"}
    >
      <label>
        Nome do serviço
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          defaultValue={service?.name}
          placeholder="Ex.: Corte clássico"
          autoFocus
        />
      </label>
      <div className="operations-field-row">
        <label>
          Valor (R$)
          <input
            name="price"
            type="number"
            min="0"
            max="10000"
            step="0.01"
            required
            defaultValue={service ? service.price_cents / 100 : ""}
            placeholder="40,00"
          />
        </label>
        <label>
          Duração (minutos)
          <input
            name="duration"
            type="number"
            min="5"
            max="480"
            required
            defaultValue={service?.duration || 30}
          />
        </label>
      </div>
      <label>
        Categoria
        <SelectField
          name="category"
          label="Categoria"
          defaultValue={service?.category || "Cabelo"}
          options={["Cabelo", "Barba", "Combos", "Cuidados", "Outros"].map(
            (value) => ({ value, label: value }),
          )}
        />
      </label>
      <label>
        <span>
          Descrição <small className="operations-optional">opcional</small>
        </span>
        <textarea
          name="description"
          maxLength={500}
          defaultValue={service?.description}
          placeholder="O cuidado que torna este serviço especial."
        />
      </label>
      <label className="operations-check">
        <input
          name="active"
          type="checkbox"
          defaultChecked={service ? !!service.active : true}
        />
        <span>Disponível para novos agendamentos</span>
      </label>
      <p className="operations-form-note">
        Alterações no catálogo não mudam os valores dos atendimentos já
        agendados.
      </p>
    </EditorModal>
  );
}
