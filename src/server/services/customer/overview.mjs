import { publicManualInfo } from "./manual-payments.mjs";
import { customerVisits } from "./accounts.mjs";
import { customerMemberships, publicPlans } from "./plans.mjs";
import { customerCharges, reconcileCharge } from "./payments.mjs";
import { businessShop } from "../business/access.mjs";
import { database } from "../../database/connection.mjs";
import { fail } from "../../http/errors.mjs";
export async function customerOverview(slug, account) {
  return {
    account,
    visits: await customerVisits(slug, account),
    plans: await publicPlans(slug),
    memberships: await customerMemberships(slug, account),
    charges: await customerCharges(slug, account),
    payments: await publicManualInfo(slug),
  };
}
export async function ownerReconcileCharge(user, id) {
  const shop = await businessShop(user, true),
    db = database();
  const row = await db
    .prepare("SELECT account_id FROM customer_charges WHERE id=? AND shop_id=?")
    .get(id, shop.id);
  if (!row) fail(404, "Cobrança não encontrada.");
  return await reconcileCharge(shop.slug, { id: row.account_id }, id);
}
