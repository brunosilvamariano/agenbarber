"use client";
import { usePlatform } from "@/components/providers/platform-provider";
import { PaymentList } from "@/features/payments/components/payment-list";
import type { Payment } from "@/types/platform";
export function PaymentsPage() {
  const { me, isAdmin, payments } = usePlatform();
  if (!me) return null;
  const paymentList = (list: Payment[]) => <PaymentList payments={list} />;
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>{isAdmin ? "Histórico de pagamentos" : "Seus pagamentos"}</h2>
          <p>
            {isAdmin
              ? "Aprovar um Pix acrescenta um mês à assinatura."
              : "Acompanhe a confirmação e a renovação da sua assinatura."}
          </p>
        </div>
      </div>
      {paymentList(payments)}
    </section>
  );
}
