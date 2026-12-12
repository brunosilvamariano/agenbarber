"use client";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { dateLabel, localDate, shiftDate } from "@/lib/calendar";
import { SelectField } from "./select-field";
import styles from "./date-field.module.css";

export function DateField({
  name,
  label,
  value,
  defaultValue = "",
  onChange,
  min = "1900-01-01",
  max = "2100-12-31",
  required,
  disabled,
}: {
  name?: string;
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const id = useId(),
    trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [internal, setInternal] = useState(defaultValue),
    selected = value ?? internal;
  const [open, setOpen] = useState(false),
    [cursor, setCursor] = useState(
      (selected || localDate()).slice(0, 7) + "-01",
    );
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const month = Number(cursor.slice(5, 7)) - 1,
    year = Number(cursor.slice(0, 4));
  const weekday = new Date(cursor + "T12:00:00Z").getUTCDay();
  const first = shiftDate(cursor, -((weekday + 6) % 7)),
    days = Array.from({ length: 42 }, (_, i) => shiftDate(first, i));
  const minimumYear = Number(min.slice(0, 4)),
    maximumYear = Number(max.slice(0, 4));
  function change(next: string) {
    setInternal(next);
    onChange?.(next);
    panel.current?.hidePopover();
    trigger.current?.focus();
  }
  function show() {
    if (disabled || !panel.current || !trigger.current) return;
    if (open) {
      panel.current.hidePopover();
      return;
    }
    const day =
      selected ||
      (localDate() < min ? min : localDate() > max ? max : localDate());
    setCursor(day.slice(0, 7) + "-01");
    panel.current.showPopover();
    const bounds = trigger.current.getBoundingClientRect(),
      height = panel.current.getBoundingClientRect().height;
    setPosition({
      left: Math.max(
        12,
        Math.min(
          bounds.left,
          window.innerWidth - Math.min(328, window.innerWidth - 24) - 12,
        ),
      ),
      top: Math.max(
        12,
        Math.min(
          bounds.bottom + 7 + height > window.innerHeight - 12
            ? bounds.top - height - 7
            : bounds.bottom + 7,
          window.innerHeight - height - 12,
        ),
      ),
    });
    requestAnimationFrame(() =>
      document.getElementById(`${id}-${day}`)?.focus(),
    );
  }
  function moveMonth(amount: number) {
    const date = new Date(cursor + "T12:00:00Z");
    date.setUTCMonth(date.getUTCMonth() + amount);
    const next = date.toISOString().slice(0, 10);
    if (
      next.slice(0, 7) >= min.slice(0, 7) &&
      next.slice(0, 7) <= max.slice(0, 7)
    )
      setCursor(next);
  }
  function navigate(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const delta: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7),
      End: 6 - ((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7),
    };
    let next;
    if (event.key in delta) next = shiftDate(day, delta[event.key]);
    if (event.key === "PageUp" || event.key === "PageDown") {
      const date = new Date(day + "T12:00:00Z");
      date.setUTCMonth(date.getUTCMonth() + (event.key === "PageUp" ? -1 : 1));
      next = date.toISOString().slice(0, 10);
    }
    if (!next) return;
    event.preventDefault();
    if (next < min || next > max) return;
    setCursor(next.slice(0, 7) + "-01");
    requestAnimationFrame(() =>
      document.getElementById(`${id}-${next}`)?.focus(),
    );
  }
  return (
    <span className={styles.field}>
      <input
        className={styles.validation}
        name={name}
        value={selected}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={() => {}}
        onInvalid={(event) => {
          event.preventDefault();
          trigger.current?.focus();
          show();
        }}
      />
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={show}
      >
        <span>
          {selected
            ? dateLabel(selected, {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })
            : "Selecionar data"}
        </span>
        <CalendarDays size={18} />
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={`Calendário: ${label}`}
        className={styles.panel}
        style={position}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        <div className={styles.heading}>
          <button
            type="button"
            aria-label="Mês anterior"
            disabled={cursor.slice(0, 7) <= min.slice(0, 7)}
            onClick={() => moveMonth(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <SelectField
            label="Mês"
            value={String(month)}
            onChange={(next) =>
              setCursor(
                `${year}-${String(Number(next) + 1).padStart(2, "0")}-01`,
              )
            }
            options={Array.from({ length: 12 }, (_, i) => ({
              value: String(i),
              label: dateLabel(`2026-${String(i + 1).padStart(2, "0")}-01`, {
                month: "long",
              }),
              disabled:
                `${year}-${String(i + 1).padStart(2, "0")}` < min.slice(0, 7) ||
                `${year}-${String(i + 1).padStart(2, "0")}` > max.slice(0, 7),
            }))}
          />
          <SelectField
            label="Ano"
            value={String(year)}
            onChange={(next) => {
              const target = `${next}-${String(month + 1).padStart(2, "0")}`;
              setCursor(
                (target < min.slice(0, 7)
                  ? min.slice(0, 7)
                  : target > max.slice(0, 7)
                    ? max.slice(0, 7)
                    : target) + "-01",
              );
            }}
            options={Array.from(
              { length: maximumYear - minimumYear + 1 },
              (_, i) => ({
                value: String(minimumYear + i),
                label: String(minimumYear + i),
              }),
            )}
          />
          <button
            type="button"
            aria-label="Próximo mês"
            disabled={cursor.slice(0, 7) >= max.slice(0, 7)}
            onClick={() => moveMonth(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div
          className={styles.grid}
          role="group"
          aria-label={dateLabel(cursor, { month: "long", year: "numeric" })}
        >
          {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((day) => (
            <span key={day} className={styles.weekday}>
              {day}
            </span>
          ))}
          {days.map((day) => (
            <button
              id={`${id}-${day}`}
              key={day}
              type="button"
              aria-label={dateLabel(day, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              aria-pressed={day === selected}
              aria-current={day === localDate() ? "date" : undefined}
              className={
                day.slice(0, 7) !== cursor.slice(0, 7)
                  ? styles.outside
                  : undefined
              }
              disabled={day < min || day > max}
              tabIndex={day === (selected || localDate()) ? 0 : -1}
              onKeyDown={(event) => navigate(event, day)}
              onClick={() => change(day)}
            >
              {Number(day.slice(8))}
            </button>
          ))}
        </div>
        <div className={styles.footer}>
          {!required && (
            <button type="button" onClick={() => change("")}>
              Limpar data
            </button>
          )}
          <button
            type="button"
            disabled={localDate() < min || localDate() > max}
            onClick={() => change(localDate())}
          >
            Hoje
          </button>
          <button
            type="button"
            onClick={() => {
              panel.current?.hidePopover();
              trigger.current?.focus();
            }}
          >
            Fechar
          </button>
        </div>
      </div>
    </span>
  );
}
