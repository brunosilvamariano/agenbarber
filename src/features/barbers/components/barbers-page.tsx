"use client";
import { useState, type CSSProperties } from "react";
import { useBusiness } from "@/features/business/components/business-provider";
import { BusinessState } from "@/features/business/components/business-state";
import { Empty } from "@/components/ui/empty-state";
import { clock, weekDays, displayPhone } from "@/lib/calendar";
import type { Barber } from "@/types/business";
import {
  Clock3,
  CalendarDays,
  Plus,
  ArrowUpRight,
  Search,
  Phone,
} from "lucide-react";
import { BarberEditor } from "./barber-editor";
export function BarbersPage() {
  const { barbers, services, loading, canManage } = useBusiness();
  const [search, setSearch] = useState(""),
    [inactive, setInactive] = useState(false),
    [editor, setEditor] = useState<Barber | null | false>(false);
  const filtered = barbers.filter(
    (barber) =>
      (inactive || barber.active) &&
      `${barber.name} ${barber.specialty}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <BusinessState />
      <div className="operations-toolbar">
        <div>
          <span className="eyebrow">SEU TIME, SUA IDENTIDADE</span>
          <p>
            {barbers.filter((b) => b.active).length} profissionais disponíveis
            na sua equipe
          </p>
        </div>
        <button
          className="primary"
          disabled={!canManage}
          onClick={() => setEditor(null)}
        >
          <Plus size={17} /> Novo profissional
        </button>
      </div>
      <div className="operations-filters">
        <label className="operations-search">
          <Search size={17} />
          <input
            aria-label="Buscar profissional"
            placeholder="Buscar nome ou especialidade"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="operations-check">
          <input
            type="checkbox"
            checked={inactive}
            onChange={(e) => setInactive(e.target.checked)}
          />
          Mostrar inativos
        </label>
      </div>
      <div className="barber-grid">
        {filtered.map((barber) => (
          <article
            className={`barber-card ${barber.active ? "" : "is-inactive"}`}
            key={barber.id}
            style={{ "--barber-color": barber.color } as CSSProperties}
          >
            <div className="barber-card-header">
              <span className="barber-avatar">
                {barber.name
                  .split(" ")
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <span className="operations-chip">
                {barber.active ? "Na sua equipe" : "Inativo"}
              </span>
            </div>
            <h2>{barber.name}</h2>
            <p className="barber-specialty">
              {barber.specialty || "Cuidado e estilo em cada atendimento."}
            </p>
            <div className="barber-detail">
              <CalendarDays size={15} />
              {[1, 2, 3, 4, 5, 6, 0]
                .filter((d) => barber.working_days.includes(d))
                .map((d) => weekDays[d])
                .join(" · ")}
            </div>
            <div className="barber-detail">
              <Clock3 size={15} />
              {clock(barber.opens)} às {clock(barber.closes)}
              {barber.break_start !== null && (
                <small>
                  Pausa {clock(barber.break_start)}–{clock(barber.break_end!)}
                </small>
              )}
            </div>
            {barber.phone && (
              <div className="barber-detail">
                <Phone size={15} />
                {displayPhone(barber.phone)}
              </div>
            )}
            <div className="barber-services">
              {barber.all_services ? (
                <span>Todos os serviços do catálogo</span>
              ) : (
                barber.service_ids.map((id) => (
                  <span key={id}>
                    {services.find((s) => s.id === id)?.name ||
                      "Serviço inativo"}
                  </span>
                ))
              )}
            </div>
            <button
              className="service-edit"
              disabled={!canManage}
              onClick={() => setEditor(barber)}
            >
              Editar perfil e escala <ArrowUpRight size={15} />
            </button>
          </article>
        ))}
      </div>
      {!loading && !filtered.length && (
        <section className="panel">
          <Empty
            title={
              search
                ? "Nenhum profissional encontrado."
                : "O talento da sua equipe começa aqui."
            }
            text={
              search
                ? "Tente outro nome ou especialidade."
                : "Adicione um profissional, defina a escala e prepare seus primeiros horários."
            }
          />
        </section>
      )}
      {editor !== false && (
        <BarberEditor
          barber={editor || undefined}
          onClose={() => setEditor(false)}
        />
      )}
    </>
  );
}
