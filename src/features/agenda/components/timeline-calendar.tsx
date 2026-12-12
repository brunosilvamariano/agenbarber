"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import { LockKeyhole, Plus } from "lucide-react";
import type { Appointment, Barber, Block } from "@/types/business";
import { clock, dateLabel, localDate, statusLabels } from "@/lib/calendar";
import { layoutIntervals, minuteOfDay } from "@/lib/timeline.mjs";
import styles from "../styles/calendar.module.css";

const SCALE = 2;
export function TimelineCalendar({
  days,
  barbers,
  mode,
  appointments,
  blocks,
  selectedDate,
  canBook,
  loading,
  onBook,
  onOpen,
  onBlock,
}: {
  days: string[];
  barbers: Barber[];
  mode: "day" | "week";
  appointments: Appointment[];
  blocks: Block[];
  selectedDate: string;
  canBook: boolean;
  loading: boolean;
  onBook: (date: string, barber?: string, time?: string) => void;
  onOpen: (appointment: Appointment) => void;
  onBlock: (block: Block) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const starts = [
    ...barbers.map((b) => b.opens),
    ...appointments.map((a) => minuteOfDay(a.starts_at)),
    ...blocks.filter((b) => !b.all_day).map((b) => b.starts),
  ];
  const ends = [
    ...barbers.map((b) => b.closes),
    ...appointments.map((a) => minuteOfDay(a.ends_at)),
    ...blocks.filter((b) => !b.all_day).map((b) => b.ends),
  ];
  const first = Math.max(0, Math.floor(Math.min(480, ...starts) / 60) * 60);
  const last = Math.min(1440, Math.ceil(Math.max(1200, ...ends) / 60) * 60);
  const height = (last - first) * SCALE;
  const columns =
    mode === "week"
      ? days.map((day) => ({ key: day, day, barber: null }))
      : barbers.map((barber) => ({
          key: String(barber.id),
          day: selectedDate,
          barber,
        }));
  const hours = Array.from(
    { length: (last - first) / 60 },
    (_, i) => first + i * 60,
  );
  useEffect(() => {
    const scroller = viewport.current;
    if (!scroller) return;
    const selected = scroller.querySelector<HTMLElement>(
      `[data-calendar-day="${selectedDate}"]`,
    );
    scroller.scrollLeft =
      mode === "week" && selected ? selected.offsetLeft - 64 : 0;
  }, [selectedDate, mode, loading]);
  return (
    <div
      ref={viewport}
      className={styles.viewport}
      tabIndex={0}
      aria-label="Grade de horários. Role para consultar os dias e horários."
      aria-busy={loading}
    >
      <div
        className={styles.canvas}
        style={{
          gridTemplateColumns: `64px repeat(${Math.max(1, columns.length)}, minmax(${mode === "week" ? 180 : 230}px, 1fr))`,
          minWidth:
            64 + Math.max(1, columns.length) * (mode === "week" ? 180 : 230),
        }}
      >
        <div className={styles.corner}>Hora</div>
        {columns.map((column) => (
          <div
            key={column.key}
            data-calendar-day={column.day}
            className={`${styles.columnHeading} ${column.day === localDate() ? styles.currentDay : ""}`}
          >
            {column.barber ? (
              <>
                <span
                  className={styles.barberAvatar}
                  style={
                    { "--event-color": column.barber.color } as CSSProperties
                  }
                >
                  {column.barber.name
                    .split(" ")
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join("")}
                </span>
                <div>
                  <strong>{column.barber.name}</strong>
                  <small>
                    {column.barber.working_days.includes(
                      new Date(column.day + "T12:00:00").getDay(),
                    )
                      ? `${clock(column.barber.opens)} – ${clock(column.barber.closes)}`
                      : "Fora da escala"}
                  </small>
                </div>
              </>
            ) : (
              <>
                <span className={styles.dayNumber}>
                  {Number(column.day.slice(8))}
                </span>
                <div>
                  <strong>{dateLabel(column.day, { weekday: "short" })}</strong>
                  <small>
                    {
                      appointments.filter((a) =>
                        a.starts_at.startsWith(column.day),
                      ).length
                    }{" "}
                    atendimentos
                  </small>
                </div>
              </>
            )}
          </div>
        ))}
        <div className={styles.hours} style={{ height }}>
          {hours.map((hour) => (
            <time key={hour} style={{ top: (hour - first) * SCALE }}>
              {clock(hour)}
            </time>
          ))}
        </div>
        {columns.map((column) => {
          const items = appointments.filter(
            (a) =>
              a.starts_at.startsWith(column.day) &&
              (!column.barber || a.barber_id === column.barber.id),
          );
          const periods = blocks.filter(
            (b) =>
              b.date === column.day &&
              (!column.barber || b.barber_id === column.barber.id),
          );
          const placed = layoutIntervals([
            ...items.map((a) => ({
              key: `a${a.id}`,
              start: minuteOfDay(a.starts_at),
              end: minuteOfDay(a.ends_at),
            })),
            ...periods.map((b) => ({
              key: `b${b.id}`,
              start: Math.max(first, b.starts),
              end: Math.min(last, b.ends),
            })),
          ]);
          const lanes = new Map(placed.map((item) => [item.key, item]));
          function position(
            key: string,
            start: number,
            end: number,
          ): CSSProperties {
            const place = lanes.get(key);
            const lane = place?.lane || 0,
              count = place?.lanes || 1;
            return {
              top: (start - first) * SCALE + 3,
              height: Math.max(25, (end - start) * SCALE - 6),
              left: `calc(${(lane / count) * 100}% + 6px)`,
              width: `calc(${100 / count}% - 12px)`,
            };
          }
          const professional = column.barber;
          const closed =
            professional &&
            (!professional.active ||
              !professional.working_days.includes(
                new Date(column.day + "T12:00:00").getDay(),
              ));
          return (
            <div
              className={styles.track}
              key={column.key}
              style={
                { height, "--half-hour": `${30 * SCALE}px` } as CSSProperties
              }
            >
              {Array.from(
                { length: (last - first) / 30 },
                (_, i) => first + i * 30,
              ).map((minute) => {
                const blocked = column.barber
                  ? periods.some(
                      (period) =>
                        period.barber_id === column.barber!.id &&
                        minute >= period.starts &&
                        minute < period.ends,
                    )
                  : barbers.length > 0 &&
                    barbers.every((barber) =>
                      periods.some(
                        (period) =>
                          period.barber_id === barber.id &&
                          minute >= period.starts &&
                          minute < period.ends,
                      ),
                    );
                const outside =
                  professional &&
                  (minute < professional.opens ||
                    minute >= professional.closes);
                const paused =
                  professional?.break_start !== null &&
                  professional?.break_start !== undefined &&
                  minute >= professional.break_start &&
                  minute < (professional.break_end || 0);
                return (
                  <button
                    key={minute}
                    className={`${styles.slot} ${outside || closed || paused || blocked ? styles.unavailable : ""}`}
                    style={{
                      top: (minute - first) * SCALE,
                      height: 30 * SCALE,
                    }}
                    disabled={
                      !canBook ||
                      !!closed ||
                      !!outside ||
                      !!paused ||
                      blocked ||
                      column.day < localDate()
                    }
                    aria-label={`Agendar às ${clock(minute)} em ${dateLabel(column.day, { day: "numeric", month: "long" })}${professional ? ` com ${professional.name}` : ""}`}
                    onClick={() =>
                      onBook(
                        column.day,
                        professional ? String(professional.id) : "",
                        clock(minute),
                      )
                    }
                  >
                    <Plus size={15} />
                    {clock(minute)}
                  </button>
                );
              })}
              {professional?.break_start !== null &&
                professional?.break_start !== undefined &&
                !closed && (
                  <span
                    className={styles.pause}
                    style={{
                      top: (professional.break_start - first) * SCALE,
                      height:
                        ((professional.break_end || professional.break_start) -
                          professional.break_start) *
                        SCALE,
                    }}
                  >
                    Pausa
                  </span>
                )}
              {items.map((item) => (
                <button
                  key={item.id}
                  className={`${styles.event} ${item.duration < 30 ? styles.compact : ""} ${["cancelled", "no_show"].includes(item.status) ? styles.cancelled : ""}`}
                  style={
                    {
                      ...position(
                        `a${item.id}`,
                        minuteOfDay(item.starts_at),
                        minuteOfDay(item.ends_at),
                      ),
                      "--event-color": item.barber_color,
                    } as CSSProperties
                  }
                  onClick={() => onOpen(item)}
                  aria-label={`${item.starts_at.slice(11)} — ${item.ends_at.slice(11)}, ${item.client_name}, ${item.barber_name}, ${statusLabels[item.status]}`}
                  title={`${item.client_name} · ${item.services.map((s) => s.name).join(" + ")} · ${statusLabels[item.status]}`}
                >
                  <span className={styles.eventTime}>
                    {item.starts_at.slice(11)} – {item.ends_at.slice(11)}
                    <i title={statusLabels[item.status]} />
                  </span>
                  <strong>{item.client_name}</strong>
                  {item.duration >= 45 && (
                    <span>{item.services.map((s) => s.name).join(" + ")}</span>
                  )}
                  {item.duration >= 65 && (
                    <small>
                      {mode === "week"
                        ? item.barber_name
                        : statusLabels[item.status]}
                    </small>
                  )}
                </button>
              ))}
              {periods.map((period) => (
                <button
                  key={period.id}
                  className={styles.block}
                  style={position(
                    `b${period.id}`,
                    Math.max(first, period.starts),
                    Math.min(last, period.ends),
                  )}
                  onClick={() => onBlock(period)}
                  aria-label={`${period.all_day ? "Dia inteiro bloqueado" : `Horário bloqueado ${clock(period.starts)} a ${clock(period.ends)}`}: ${period.reason}`}
                >
                  <span>
                    <LockKeyhole size={13} />
                    {period.all_day
                      ? "Dia inteiro"
                      : `${clock(period.starts)} – ${clock(period.ends)}`}
                  </span>
                  <strong>{period.reason || "Horário bloqueado"}</strong>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
