import { shopFor } from "../subscriptions.mjs";
import { subscriptionStatus } from "../../domain/subscription.mjs";
import { fail } from "../../http/errors.mjs";

export async function businessShop(user, write = false) {
  if (user.role !== "owner")
    fail(403, "Esta área pertence ao responsável da barbearia.");
  const shop = await shopFor(user.id);
  if (!shop) fail(404, "Seu espaço não foi encontrado.");
  if (write && subscriptionStatus(shop) !== "active")
    fail(
      402,
      "Ative sua assinatura para cadastrar e alterar atendimentos. Seu histórico continua disponível para consulta.",
    );
  return shop;
}
