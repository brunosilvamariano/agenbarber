"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { Badge } from "@/components/ui/badge";
import { Empty } from "@/components/ui/empty-state";
import { api } from "@/lib/api";
import { date } from "@/lib/format";
import type { Shop } from "@/types/platform";
export function ShopTable({ shops: list }: { shops: Shop[] }) {
  const { busy, action, refresh, setToast } = usePlatform();
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Barbearia</th>
            <th>Responsável</th>
            <th>Situação</th>
            <th>Validade</th>
            <th>Plano</th>
            <th>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id}>
              <td>
                <div className="cell-name">
                  <span className="avatar">
                    {s.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <strong>{s.name}</strong>
                    <small>Desde {date(s.created_at)}</small>
                  </div>
                </div>
              </td>
              <td>
                <strong className="normal">{s.owner}</strong>
                <small>{s.email}</small>
              </td>
              <td>
                <Badge status={s.status} />
              </td>
              <td>{date(s.expires_at)}</td>
              <td>
                R$ 50<span className="muted"> / mês</span>
              </td>
              <td>
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      !confirm(
                        s.status === "suspended"
                          ? "Restaurar o acesso conforme a validade da assinatura?"
                          : "Suspender o acesso desta barbearia?",
                      )
                    )
                      return;
                    void action(async () => {
                      await api(`/shops/${s.id}/status`, "POST", {
                        status:
                          s.status === "suspended" ? "restore" : "suspended",
                      });
                      await refresh();
                      setToast("Situação atualizada.");
                    });
                  }}
                >
                  {s.status === "suspended" ? "Restaurar" : "Suspender"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!list.length && (
        <Empty text="As barbearias cadastradas aparecerão aqui." />
      )}
    </div>
  );
}
