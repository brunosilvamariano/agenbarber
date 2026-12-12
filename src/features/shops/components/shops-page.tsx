"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { ShopTable } from "@/features/shops/components/shop-table";
import { labels } from "@/lib/format";
import type { Shop } from "@/types/platform";
import { Search } from "lucide-react";
import { SelectField } from "@/components/ui/select-field";
export function ShopsPage() {
  const { me, search, setSearch, filter, setFilter, shops } = usePlatform();
  if (!me) return null;
  const shopTable = (list: Shop[]) => <ShopTable shops={list} />;
  const filtered = shops.filter(
    (s) =>
      (filter === "all" || s.status === filter) &&
      `${s.name} ${s.owner} ${s.email}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>
            Cadastros <span className="number-tag">{shops.length}</span>
          </h2>
          <p>Consulte cadastros e gerencie o acesso.</p>
        </div>
      </div>
      <div className="toolbar">
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Buscar barbearia"
            placeholder="Buscar nome, responsável ou e-mail"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="toolbar-filter">
          <SelectField
            label="Filtrar situação"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Todas as situações" },
              ...["active", "pending", "expired", "suspended"].map((value) => ({
                value,
                label: labels[value],
              })),
            ]}
          />
        </div>
      </div>
      {shopTable(filtered)}
    </section>
  );
}
