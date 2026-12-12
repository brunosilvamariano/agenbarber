"use client";
import { PhoneField } from "@/components/ui/phone-field";
import { TimeField } from "@/components/ui/time-field";
import { useState, type FormEvent } from "react";
import { useBusiness } from "@/features/business/components/business-provider";
import { EditorModal } from "@/features/business/components/editor-modal";
import { clock, weekDays } from "@/lib/calendar";
import type { Barber } from "@/types/business";
export const barberColors = [
  "#9b744f",
  "#737b5f",
  "#69748b",
  "#a57664",
  "#8b6470",
  "#777575",
];
export function BarberEditor({
  barber,
  onClose,
}: {
  barber?: Barber;
  onClose: () => void;
}) {
  const { services, mutate, busy } = useBusiness();
  const [error, setError] = useState(""),
    [days, setDays] = useState(barber?.working_days || [1, 2, 3, 4, 5, 6]),
    [all, setAll] = useState(barber ? !!barber.all_services : true),
    [pause, setPause] = useState(barber ? barber.break_start !== null : true),
    [selected, setSelected] = useState<number[]>(barber?.service_ids || []),
    [color, setColor] = useState(barber?.color || barberColors[0]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      await mutate(
        `/business/barbers${barber ? "/" + barber.id : ""}`,
        barber ? "PUT" : "POST",
        {
          name: fields.get("name"),
          phone: fields.get("phone"),
          specialty: fields.get("specialty"),
          opens: fields.get("opens"),
          closes: fields.get("closes"),
          break_start: pause ? fields.get("break_start") : null,
          break_end: pause ? fields.get("break_end") : null,
          working_days: days,
          color,
          all_services: all,
          service_ids: all
            ? []
            : selected.filter((id) =>
                services.some((s) => s.id === id && s.active),
              ),
          active: fields.has("active"),
        },
        barber
          ? "Profissional e escala atualizados."
          : "Profissional adicionado à sua equipe.",
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <EditorModal
      title={barber ? "Editar profissional" : "Novo profissional"}
      eyebrow="SUA EQUIPE"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel={barber ? "Salvar profissional" : "Adicionar profissional"}
    >
      <label>
        Nome do profissional
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          defaultValue={barber?.name}
          placeholder="Nome e sobrenome"
          autoFocus
        />
      </label>
      <div className="operations-field-row">
        <label>
          <span>
            Telefone <small className="operations-optional">opcional</small>
          </span>
          <PhoneField
            name="phone"
            maxLength={30}
            defaultValue={barber?.phone}
            placeholder="(11) 99999-9999"
          />
        </label>
        <label>
          <span>
            Especialidade{" "}
            <small className="operations-optional">opcional</small>
          </span>
          <input
            name="specialty"
            maxLength={200}
            defaultValue={barber?.specialty}
            placeholder="Ex.: Degradê e barba"
          />
        </label>
      </div>
      <div className="operations-field">
        <span>Dias de atendimento</span>
        <div className="day-picker">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={days.includes(day)}
              onClick={() =>
                setDays(
                  days.includes(day)
                    ? days.filter((d) => d !== day)
                    : [...days, day],
                )
              }
            >
              {weekDays[day]}
            </button>
          ))}
        </div>
      </div>
      <div className="operations-field-row">
        <label>
          Início do expediente
          <TimeField
            name="opens"
            label="Início do expediente"
            required
            defaultValue={clock(barber?.opens ?? 540)}
          />
        </label>
        <label>
          Fim do expediente
          <TimeField
            name="closes"
            label="Fim do expediente"
            required
            defaultValue={clock(barber?.closes ?? 1140)}
          />
        </label>
      </div>
      <label className="operations-check">
        <input
          type="checkbox"
          checked={pause}
          onChange={(e) => setPause(e.target.checked)}
        />
        Reservar uma pausa no expediente
      </label>
      {pause && (
        <div className="operations-field-row">
          <label>
            Início da pausa
            <TimeField
              name="break_start"
              label="Início da pausa"
              required
              defaultValue={clock(barber?.break_start ?? 720)}
            />
          </label>
          <label>
            Fim da pausa
            <TimeField
              name="break_end"
              label="Fim da pausa"
              required
              defaultValue={clock(barber?.break_end ?? 780)}
            />
          </label>
        </div>
      )}
      <label className="operations-check">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => setAll(e.target.checked)}
        />
        Atende todos os serviços do catálogo
      </label>
      {!all && (
        <div className="service-checkboxes">
          {services
            .filter((s) => s.active)
            .map((service) => (
              <label className="operations-check" key={service.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(service.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, service.id]
                        : selected.filter((id) => id !== service.id),
                    )
                  }
                />
                {service.name}
              </label>
            ))}
          {!services.some((s) => s.active) && (
            <p>Cadastre serviços antes de definir as especialidades.</p>
          )}
        </div>
      )}
      <div className="operations-field">
        <span>Identificação na agenda</span>
        <div className="color-picker">
          {barberColors.map((value) => (
            <button
              type="button"
              key={value}
              style={{ background: value }}
              aria-label={`Cor ${value}`}
              aria-pressed={value === color}
              onClick={() => setColor(value)}
            />
          ))}
        </div>
      </div>
      <label className="operations-check">
        <input
          name="active"
          type="checkbox"
          defaultChecked={barber ? !!barber.active : true}
        />
        Disponível para novos atendimentos
      </label>
      <p className="operations-form-note">
        Alterações na escala valem para novos horários. Atendimentos já
        agendados permanecem na agenda para você acompanhar.
      </p>
    </EditorModal>
  );
}
