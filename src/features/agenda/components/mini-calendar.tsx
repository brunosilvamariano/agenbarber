"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dateLabel, localDate, shiftDate } from "@/lib/calendar";
import styles from "../styles/calendar.module.css";

export function MiniCalendar({
  selected,
  onSelect,
  appointmentDates,
}: {
  selected: string;
  onSelect: (day: string) => void;
  appointmentDates: Set<string>;
}) {
  const [cursor, setCursor] = useState(selected.slice(0, 7) + "-01");
  const weekday = new Date(cursor + "T12:00:00").getDay();
  const start = shiftDate(cursor, -((weekday + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(start, i));
  function move(amount: number) {
    const date = new Date(cursor + "T12:00:00Z");
    date.setUTCMonth(date.getUTCMonth() + amount);
    setCursor(date.toISOString().slice(0, 10));
  }
  return (
    <section className={styles.miniCalendar} aria-label="Calendário do mês">
      <div className={styles.miniHeading}>
        <h2>{dateLabel(cursor, { month: "long", year: "numeric" })}</h2>
        <div>
          <button onClick={() => move(-1)} aria-label="Mês anterior">
            <ChevronLeft size={17} />
          </button>
          <button onClick={() => move(1)} aria-label="Próximo mês">
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      <div className={styles.miniGrid}>
        {["S", "T", "Q", "Q", "S", "S", "D"].map((day, i) => (
          <span className={styles.weekday} key={i} aria-hidden="true">
            {day}
          </span>
        ))}
        {days.map((day) => (
          <button
            key={day}
            className={`${styles.miniDay} ${day.slice(0, 7) !== cursor.slice(0, 7) ? styles.otherMonth : ""} ${day === localDate() ? styles.today : ""}`}
            aria-label={dateLabel(day, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            aria-pressed={day === selected}
            onClick={() => {
              setCursor(day.slice(0, 7) + "-01");
              onSelect(day);
            }}
          >
            {Number(day.slice(8))}
            {appointmentDates.has(day) && <i aria-hidden="true" />}
          </button>
        ))}
      </div>
      <button
        className={styles.miniToday}
        onClick={() => {
          setCursor(localDate().slice(0, 7) + "-01");
          onSelect(localDate());
        }}
      >
        Voltar para hoje
      </button>
    </section>
  );
}
