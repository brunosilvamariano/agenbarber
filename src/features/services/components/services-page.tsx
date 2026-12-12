"use client";
import { useState } from "react";
import { useBusiness } from "@/features/business/components/business-provider";
import { BusinessState } from "@/features/business/components/business-state";
import { Empty } from "@/components/ui/empty-state";
import { money } from "@/lib/format";
import type { Service } from "@/types/business";
import { Clock3, Plus, Scissors, Search, ArrowUpRight } from "lucide-react";
import { ServiceEditor } from "./service-editor";
export function ServicesPage() {
  const { services, loading, canManage } = useBusiness();
  const [search, setSearch] = useState(""),
    [showInactive, setShowInactive] = useState(false),
    [editor, setEditor] = useState<Service | null | false>(false);
  const filtered = services.filter(
    (service) =>
      (showInactive || service.active) &&
      `${service.name} ${service.category}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <BusinessState />
      <div className="operations-toolbar">
        <div>
          <span className="eyebrow">SEU CATÁLOGO</span>
          <p>
            {services.filter((s) => s.active).length} serviços disponíveis para
            seus clientes
          </p>
        </div>
        <button
          className="primary"
          disabled={!canManage}
          onClick={() => setEditor(null)}
        >
          <Plus size={17} /> Novo serviço
        </button>
      </div>
      <div className="operations-filters">
        <label className="operations-search">
          <Search size={17} />
          <input
            aria-label="Buscar serviço"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou categoria"
          />
        </label>
        <label className="operations-check">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
          />
          Mostrar inativos
        </label>
      </div>
      <div className="service-grid">
        {filtered.map((service) => (
          <article
            className={`service-card ${!service.active ? "is-inactive" : ""}`}
            key={service.id}
          >
            <div className="service-card-top">
              <span className="operations-icon">
                <Scissors size={22} strokeWidth={1.3} />
              </span>
              <span className="operations-chip">
                {service.active ? service.category : "Inativo"}
              </span>
            </div>
            <h2>{service.name}</h2>
            <p>
              {service.description ||
                "Um cuidado com a assinatura do seu negócio."}
            </p>
            <div className="service-card-bottom">
              <strong>{money(service.price_cents)}</strong>
              <span>
                <Clock3 size={14} />
                {service.duration} min
              </span>
            </div>
            <button
              className="service-edit"
              disabled={!canManage}
              onClick={() => setEditor(service)}
            >
              Editar serviço <ArrowUpRight size={15} />
            </button>
          </article>
        ))}
      </div>
      {!loading && !filtered.length && (
        <section className="panel">
          <Empty
            title={
              search
                ? "Nenhum serviço encontrado."
                : "Seu próximo cuidado começa aqui."
            }
            text={
              search
                ? "Tente outro nome ou categoria."
                : "Cadastre o primeiro serviço com preço e duração. Ele ficará disponível para sua agenda."
            }
          />
        </section>
      )}
      {editor !== false && (
        <ServiceEditor
          service={editor || undefined}
          onClose={() => setEditor(false)}
        />
      )}
    </>
  );
}
