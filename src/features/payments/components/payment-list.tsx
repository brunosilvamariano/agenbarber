"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { Badge } from "@/components/ui/badge";
import { Empty } from "@/components/ui/empty-state";
import { date, money } from "@/lib/format";
import type { Payment } from "@/types/platform";
import { ArrowUpRight, Wallet } from "lucide-react";
export function PaymentList({ payments: list }: { payments: Payment[] }) {
  const { me, isAdmin, setReview } = usePlatform();
  if (!me) return null;
  return (
    <div className="payment-list">
      {list.map((p) => (
        <article className="payment-row" key={p.id}>
          <span className="payment-icon">
            <Wallet size={20} />
          </span>
          <div className="payment-info">
            <strong>{isAdmin ? p.shop_name : "Assinatura Essencial"}</strong>
            <small>
              Pix · {date(p.created_at)} · #{p.id}
            </small>
            {p.note && <p className="payment-note">{p.note}</p>}
          </div>
          <strong>{money(p.amount)}</strong>
          <Badge status={p.status} />
          {isAdmin && p.status === "pending" && (
            <button className="secondary" onClick={() => setReview(p)}>
              Conferir <ArrowUpRight size={15} />
            </button>
          )}
        </article>
      ))}
      {!list.length && <Empty text="Nenhum pagamento por aqui ainda." />}
    </div>
  );
}
