"use client";
import { useState, type FormEvent } from "react";
import { CalendarRange, LockKeyhole } from "lucide-react";
import { useBusiness } from "@/features/business/components/business-provider";
import { EditorModal } from "@/features/business/components/editor-modal";
import { SelectField } from "@/components/ui/select-field";
import { DateField } from "@/components/ui/date-field";
import { TimeField } from "@/components/ui/time-field";
import { shiftDate, weekDays } from "@/lib/calendar";
import styles from "../styles/block-editor.module.css";
export function BlockEditor({
  date,
  onClose,
  onSaved,
}: {
  date: string;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const { barbers, mutate, busy } = useBusiness();
  const [error, setError] = useState(""),
    [mode, setMode] = useState("day"),
    [from, setFrom] = useState(date),
    [until, setUntil] = useState(date);
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]),
    [allDay, setAllDay] = useState(true),
    [barber, setBarber] = useState(
      String(barbers.find((b) => b.active)?.id || "all"),
    );
  function preset(next: string) {
    setMode(next);
    if (next === "day") {
      setUntil(from);
      return;
    }
    if (next === "week") {
      const start = shiftDate(
        from,
        -((new Date(from + "T12:00:00Z").getUTCDay() + 6) % 7),
      );
      setFrom(start);
      setUntil(shiftDate(start, 6));
    }
    if (next === "month") {
      setFrom(from.slice(0, 7) + "-01");
      const end = new Date(from + "T12:00:00Z");
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      setUntil(end.toISOString().slice(0, 10));
    }
  }
  const span = Math.round((Date.parse(until) - Date.parse(from)) / 86400e3);
  const count =
    span >= 0 && span <= 365
      ? Array.from({ length: span + 1 }, (_, i) => shiftDate(from, i)).filter(
          (day) => days.includes(new Date(day + "T12:00:00Z").getUTCDay()),
        ).length
      : 0;
  const professionals =
    barber === "all" ? barbers.filter((b) => b.active).length : 1;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      await mutate(
        "/business/blocks",
        "POST",
        {
          barber_id: barber === "all" ? "all" : Number(barber),
          date: from,
          until: mode === "day" ? from : until,
          weekdays: mode === "day" ? [0, 1, 2, 3, 4, 5, 6] : days,
          all_day: allDay,
          starts: fields.get("starts"),
          ends: fields.get("ends"),
          reason: fields.get("reason"),
        },
        "Período bloqueado na sua agenda.",
      );
      await onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <EditorModal
      title="Reserve tempo para você."
      eyebrow="BLOQUEAR AGENDA"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel="Bloquear período"
    >
      <div
        className={styles.presets}
        role="group"
        aria-label="Duração do bloqueio"
      >
        {[
          { value: "day", label: "Um dia" },
          { value: "week", label: "Uma semana" },
          { value: "month", label: "Um mês" },
          { value: "custom", label: "Personalizar" },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={mode === option.value}
            onClick={() => preset(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <label>
        Profissional
        <SelectField
          label="Profissional do bloqueio"
          value={barber}
          onChange={setBarber}
          disabled={busy}
          required
          options={[
            { value: "all", label: "Toda a equipe" },
            ...barbers
              .filter((b) => b.active)
              .map((b) => ({ value: String(b.id), label: b.name })),
          ]}
        />
      </label>
      <div className="operations-field-row">
        <label>
          {mode === "day" ? "Dia" : "Data inicial"}
          <DateField
            label="Data inicial do bloqueio"
            value={from}
            required
            onChange={(next) => {
              setFrom(next);
              if (mode === "day" || next > until) setUntil(next);
            }}
          />
        </label>
        {mode !== "day" && (
          <label>
            Data final
            <DateField
              label="Data final do bloqueio"
              value={until}
              min={from}
              required
              onChange={setUntil}
            />
          </label>
        )}
      </div>
      {mode !== "day" && (
        <div className={styles.week}>
          <span>Repetir nos dias</span>
          <div role="group" aria-label="Dias da semana do bloqueio">
            {[1, 2, 3, 4, 5, 6, 0].map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={days.includes(day)}
                onClick={() =>
                  setDays((current) =>
                    current.includes(day)
                      ? current.filter((d) => d !== day)
                      : [...current, day],
                  )
                }
              >
                {weekDays[day]}
              </button>
            ))}
          </div>
          <small>
            Selecione todos para férias ou apenas os dias da sua rotina.
          </small>
        </div>
      )}
      <label className={styles.toggle}>
        <span>
          <strong>Dia inteiro</strong>
          <small>Feche todos os horários nas datas escolhidas.</small>
        </span>
        <input
          type="checkbox"
          checked={allDay}
          onChange={(event) => setAllDay(event.target.checked)}
          role="switch"
        />
      </label>
      {!allDay && (
        <div className="operations-field-row">
          <label>
            A partir de
            <TimeField
              name="starts"
              label="Início do bloqueio"
              required
              defaultValue="09:00"
            />
          </label>
          <label>
            Até
            <TimeField
              name="ends"
              label="Fim do bloqueio"
              required
              defaultValue="10:00"
            />
          </label>
        </div>
      )}
      <label>
        Motivo
        <input
          name="reason"
          maxLength={200}
          placeholder="Ex.: Férias, compromisso, manutenção…"
        />
      </label>
      <div className={styles.preview}>
        <CalendarRange size={21} />
        <div>
          <strong>
            {mode === "day" ? 1 : count}{" "}
            {(mode === "day" ? 1 : count) === 1
              ? "dia selecionado"
              : "dias selecionados"}{" "}
            · {professionals}{" "}
            {professionals === 1 ? "profissional" : "profissionais"}
          </strong>
          <p>
            {allDay ? "Dia inteiro" : "A mesma faixa de horário em cada dia"}.
            Você poderá liberar uma ocorrência ou todo o período depois.
          </p>
        </div>
      </div>
      <p className={styles.note}>
        <LockKeyhole size={15} />O sistema confere o período completo antes de
        salvar. Se houver um atendimento ou bloqueio, você verá a data do
        conflito para ajustar a seleção.
      </p>
    </EditorModal>
  );
}
