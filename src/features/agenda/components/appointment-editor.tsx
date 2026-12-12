"use client";
import { DateField } from "@/components/ui/date-field";
import { useEffect, useState, type FormEvent } from "react";
import { useBusiness } from "@/features/business/components/business-provider";
import { EditorModal } from "@/features/business/components/editor-modal";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { localDate } from "@/lib/calendar";
import type { Appointment, Client } from "@/types/business";
import { ClientEditor } from "@/features/clients/components/client-editor";
import { SelectField } from "@/components/ui/select-field";
import { Plus, Clock3, Scissors, RefreshCw } from "lucide-react";
export function AppointmentEditor({
  appointment,
  initialDate,
  initialBarber,
  initialTime = "",
  onClose,
  onSaved,
}: {
  appointment?: Appointment;
  initialDate: string;
  initialBarber?: string;
  initialTime?: string;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const { services, barbers, clients, mutate, busy } = useBusiness();
  const [clientId, setClientId] = useState(appointment?.client_id || 0),
    [barberId, setBarberId] = useState(
      appointment?.barber_id || Number(initialBarber) || 0,
    ),
    [serviceIds, setServiceIds] = useState<number[]>(
      appointment?.services.map((s) => s.service_id) || [],
    ),
    [date, setDate] = useState(
      appointment?.starts_at.slice(0, 10) || initialDate,
    ),
    [time, setTime] = useState(appointment?.starts_at.slice(11) || initialTime),
    [error, setError] = useState(""),
    [slots, setSlots] = useState<string[]>([]),
    [availabilityError, setAvailabilityError] = useState(""),
    [slotLoading, setSlotLoading] = useState(false),
    [newClient, setNewClient] = useState(false),
    [retry, setRetry] = useState(0);
  const eligible = barbers.filter(
    (b) =>
      b.active &&
      (b.all_services || serviceIds.every((id) => b.service_ids.includes(id))),
  );
  const [quote, setQuote] = useState<{
      duration: number;
      total_cents: number;
    } | null>(null),
    [notes, setNotes] = useState(appointment?.notes || "");
  const selectedServices = services.filter((s) => serviceIds.includes(s.id));
  const duration =
      quote?.duration ??
      selectedServices.reduce((sum, s) => sum + s.duration, 0),
    total =
      quote?.total_cents ??
      selectedServices.reduce((sum, s) => sum + s.price_cents, 0);
  const serviceKey = serviceIds.join(",");
  useEffect(() => {
    if (!barberId || !serviceKey || !date) {
      setSlots([]);
      setQuote(null);
      setSlotLoading(false);
      return;
    }
    let alive = true;
    setSlotLoading(true);
    setQuote(null);
    setAvailabilityError("");
    const query = new URLSearchParams({
      date,
      barber_id: String(barberId),
      service_ids: serviceKey,
      ...(clientId ? { client_id: String(clientId) } : {}),
      ...(appointment ? { exclude_id: String(appointment.id) } : {}),
    });
    api<{ slots: string[]; duration: number; total_cents: number }>(
      `/business/availability?${query}`,
    )
      .then((result) => {
        if (alive) {
          setSlots(result.slots);
          setQuote(result);
          setTime((current) => (result.slots.includes(current) ? current : ""));
        }
      })
      .catch((e) => {
        if (alive) {
          setAvailabilityError(e.message);
          setSlots([]);
          setTime("");
        }
      })
      .finally(() => {
        if (alive) setSlotLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [barberId, serviceKey, date, clientId, appointment, retry]);
  function toggleService(id: number) {
    const next = serviceIds.includes(id)
      ? serviceIds.filter((s) => s !== id)
      : [...serviceIds, id];
    setServiceIds(next);
    const barber = barbers.find((b) => b.id === barberId);
    if (
      barber &&
      !barber.all_services &&
      next.some((service) => !barber.service_ids.includes(service))
    )
      setBarberId(0);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      if (!clientId || !barberId || !serviceIds.length || !time)
        throw new Error(
          "Escolha cliente, serviços, profissional e um horário disponível.",
        );
      await mutate(
        `/business/appointments${appointment ? "/" + appointment.id : ""}`,
        appointment ? "PUT" : "POST",
        {
          client_id: clientId,
          barber_id: barberId,
          service_ids: serviceIds,
          date,
          time,
          notes,
          version: appointment?.version,
        },
        appointment
          ? "Atendimento reagendado."
          : "Seu próximo atendimento está na agenda.",
      );
      await onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setRetry((value) => value + 1);
    }
  }
  return (
    <>
      {!newClient && (
        <EditorModal
          title={appointment ? "Reagendar atendimento" : "Novo atendimento"}
          eyebrow={appointment ? "REAGENDAR ATENDIMENTO" : "NOVO AGENDAMENTO"}
          onClose={onClose}
          onSubmit={submit}
          busy={busy}
          error={error}
          submitLabel={
            appointment ? "Salvar reagendamento" : "Confirmar agendamento"
          }
        >
          <div className="operations-label-action">
            <label htmlFor="appointment-client">Cliente</label>
            <button
              type="button"
              className="text-button"
              onClick={() => setNewClient(true)}
            >
              <Plus size={13} /> Cadastrar cliente
            </button>
          </div>
          <SelectField
            id="appointment-client"
            label="Cliente"
            required
            value={clientId ? String(clientId) : ""}
            onChange={(value) => setClientId(Number(value))}
            placeholder="Selecione seu cliente"
            disabled={busy}
            options={clients
              .filter((c) => c.active)
              .map((client) => ({
                value: String(client.id),
                label: `${client.name} · ${client.phone}`,
              }))}
          />
          <div className="operations-field">
            <span>Serviços do atendimento</span>
            <div className="appointment-services">
              {services
                .filter((s) => s.active || serviceIds.includes(s.id))
                .map((service) => (
                  <label
                    key={service.id}
                    className={serviceIds.includes(service.id) ? "chosen" : ""}
                  >
                    <input
                      type="checkbox"
                      checked={serviceIds.includes(service.id)}
                      onChange={() => toggleService(service.id)}
                    />
                    <span>
                      <strong>{service.name}</strong>
                      <small>
                        {service.duration} min
                        {!service.active
                          ? " · Inativo: remova para continuar"
                          : ""}
                      </small>
                    </span>
                    <b>{money(service.price_cents)}</b>
                  </label>
                ))}
            </div>
            {!services.some((s) => s.active) && (
              <p className="operations-form-note">
                Cadastre seus serviços antes de criar um atendimento.
              </p>
            )}
          </div>
          <div className="operations-field-row">
            <label>
              Profissional
              <SelectField
                label="Profissional"
                required
                value={barberId ? String(barberId) : ""}
                onChange={(value) => {
                  setBarberId(Number(value));
                  setTime("");
                }}
                placeholder="Escolha o profissional"
                disabled={busy}
                options={eligible.map((b) => ({
                  value: String(b.id),
                  label: b.name,
                }))}
              />
            </label>
            <label>
              Dia do atendimento
              <DateField
                label="Dia do atendimento"
                required
                min={localDate()}
                value={date}
                onChange={(next) => {
                  setDate(next);
                  setTime("");
                }}
              />
            </label>
          </div>
          <div className="operations-field">
            <span>Horários disponíveis</span>
            {slotLoading ? (
              <p className="operations-form-note" role="status">
                Conferindo a disponibilidade…
              </p>
            ) : availabilityError ? (
              <div className="form-error">
                {availabilityError}
                <button
                  type="button"
                  onClick={() => setRetry((v) => v + 1)}
                  aria-label="Atualizar horários"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
            ) : !barberId || !serviceIds.length ? (
              <p className="operations-form-note">
                Escolha os serviços e o profissional para ver os horários.
              </p>
            ) : slots.length ? (
              <div className="slot-picker">
                {slots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={time === slot}
                    onClick={() => setTime(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            ) : (
              <p className="operations-form-note">
                Não há horários livres para esta combinação. Tente outro dia ou
                profissional.
              </p>
            )}
          </div>
          <label>
            <span>
              Observação <small className="operations-optional">opcional</small>
            </span>
            <textarea
              name="notes"
              maxLength={1000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Algum detalhe para cuidar neste encontro?"
            />
          </label>
          <div className="appointment-total">
            <span>
              <Scissors size={16} />
              {serviceIds.length} serviço{serviceIds.length !== 1 ? "s" : ""}
            </span>
            <span>
              <Clock3 size={15} />
              {duration} min
            </span>
            <strong>{money(total)}</strong>
          </div>
          {appointment && (
            <p className="operations-form-note">
              Ao manter os mesmos serviços, o reagendamento preserva o preço e a
              duração originais.
            </p>
          )}
        </EditorModal>
      )}
      {newClient && (
        <ClientEditor
          onClose={() => setNewClient(false)}
          onSaved={(client: Client) => setClientId(client.id)}
        />
      )}
    </>
  );
}
