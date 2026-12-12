"use client";
import { useState } from "react";
import { useBusiness } from "@/features/business/components/business-provider";
import { BusinessState } from "@/features/business/components/business-state";
import { Empty } from "@/components/ui/empty-state";
import { displayPhone, dateLabel } from "@/lib/calendar";
import type { Client } from "@/types/business";
import { Plus, Search, History, ArrowUpRight, UsersRound } from "lucide-react";
import { ClientEditor } from "./client-editor";
import { ClientHistory } from "./client-history";
export function ClientsPage() {
  const { clients, loading, canManage } = useBusiness();
  const [search, setSearch] = useState(""),
    [inactive, setInactive] = useState(false),
    [editor, setEditor] = useState<Client | null | false>(false),
    [history, setHistory] = useState<Client | null>(null);
  const filtered = clients.filter(
    (client) =>
      (inactive || client.active) &&
      `${client.name} ${client.phone} ${client.email}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <BusinessState />
      <section className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">QUEM FAZ PARTE DA SUA HISTÓRIA</span>
            <h2>
              Seus clientes{" "}
              <span className="number-tag">
                {clients.filter((c) => c.active).length}
              </span>
            </h2>
            <p>Contatos, preferências e cada visita em um só lugar.</p>
          </div>
          <button
            className="primary"
            disabled={!canManage}
            onClick={() => setEditor(null)}
          >
            <Plus size={16} /> Novo cliente
          </button>
        </div>
        <div className="operations-filters operations-filters-inset">
          <label className="operations-search">
            <Search size={17} />
            <input
              aria-label="Buscar cliente"
              placeholder="Buscar nome, telefone ou e-mail"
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
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Contato</th>
                <th>Visitas concluídas</th>
                <th>Última visita</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((client) => (
                <tr key={client.id}>
                  <td>
                    <div className="cell-name">
                      <span className="avatar">
                        {client.name
                          .split(" ")
                          .slice(0, 2)
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase()}
                      </span>
                      <div>
                        <strong>{client.name}</strong>
                        <small>
                          {client.active ? "Seu cliente" : "Cadastro inativo"}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong className="normal">
                      {displayPhone(client.phone)}
                    </strong>
                    <small>{client.email || "Sem e-mail informado"}</small>
                  </td>
                  <td>{client.visits}</td>
                  <td>
                    {client.last_visit
                      ? dateLabel(client.last_visit.slice(0, 10), {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "Primeira visita em breve"}
                  </td>
                  <td>
                    <div className="operations-row-actions">
                      <button
                        className="text-button"
                        onClick={() => setHistory(client)}
                      >
                        <History size={14} /> Histórico
                      </button>
                      <button
                        className="text-button"
                        disabled={!canManage}
                        onClick={() => setEditor(client)}
                      >
                        Editar <ArrowUpRight size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && !filtered.length && (
          <Empty
            title={
              search
                ? "Nenhum cliente com esses dados."
                : "O próximo encontro começa com um nome."
            }
            text={
              search
                ? "Tente outro nome ou telefone."
                : "Cadastre seu primeiro cliente para preparar o atendimento."
            }
          />
        )}
      </section>
      <div className="bottom-note">
        <UsersRound size={15} /> Seus contatos e observações ficam no seu
        espaço.
      </div>
      {editor !== false && (
        <ClientEditor
          client={editor || undefined}
          onClose={() => setEditor(false)}
        />
      )}{" "}
      {history && (
        <ClientHistory client={history} onClose={() => setHistory(null)} />
      )}
    </>
  );
}
