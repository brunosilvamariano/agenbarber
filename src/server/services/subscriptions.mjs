import { database, transaction } from "../database/connection.mjs";
import { nextExpiry, subscriptionStatus } from "../domain/subscription.mjs";
import { getSettings } from "./settings.mjs";
import { audit } from "./audit.mjs";
import { fail } from "../http/errors.mjs";
import { logoUrl } from "./shop-logo.mjs";

export const MONTHLY_PRICE = 5000;
export const shopFor = async (userId) =>
  await database().prepare("SELECT * FROM shops WHERE user_id=?").get(userId);
export async function getAccount(user) {
  const shop = await shopFor(user.id);
  return {
    user,
    shop: shop
      ? { ...shop, status: subscriptionStatus(shop), logo_url: logoUrl(shop) }
      : null,
    settings: await getSettings(),
    payments: shop
      ? await database()
          .prepare("SELECT * FROM payments WHERE shop_id=? ORDER BY id DESC")
          .all(shop.id)
      : [],
  };
}
export async function getAdminDashboard() {
  const db = database();
  return {
    shops: (
      await db
        .prepare(
          "SELECT s.*,u.name AS owner,u.email FROM shops s JOIN users u ON u.id=s.user_id ORDER BY s.id DESC",
        )
        .all()
    ).map((shop) => ({ ...shop, status: subscriptionStatus(shop) })),
    payments: await db
      .prepare(
        "SELECT p.*,s.name AS shop_name,u.name AS owner FROM payments p JOIN shops s ON s.id=p.shop_id JOIN users u ON u.id=s.user_id ORDER BY p.id DESC",
      )
      .all(),
    audit: await db
      .prepare(
        "SELECT a.*,u.name FROM audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 20",
      )
      .all(),
    settings: await getSettings(),
  };
}
export async function notifyPayment(body, user) {
  const shop = await shopFor(user.id);
  if (!shop) fail(403, "Apenas barbearias podem informar pagamentos.");
  if (!(await getSettings()).pixKey)
    fail(400, "O administrador ainda não configurou o Pix.");
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > 500) fail(400, "A observação deve ter até 500 caracteres.");
  await transaction(async (db) => {
    if (
      await db
        .prepare("SELECT id FROM payments WHERE shop_id=? AND status='pending'")
        .get(shop.id)
    )
      fail(409, "Já existe um pagamento em análise.");
    await db
      .prepare("INSERT INTO payments(shop_id,amount,note) VALUES(?,?,?)")
      .run(shop.id, MONTHLY_PRICE, note);
    await audit(user.id, `Pagamento informado pela barbearia #${shop.id}`);
  }, `shop:${shop.id}`);
}
export async function reviewPayment(id, decision, user) {
  if (!["approve", "reject"].includes(decision)) fail(400, "Decisão inválida.");
  return await transaction(async (db) => {
    const payment = await db
      .prepare("SELECT * FROM payments WHERE id=?")
      .get(id);
    if (!payment || payment.status !== "pending")
      fail(409, "Pagamento não está mais pendente.");
    let expires = null;
    if (decision === "approve") {
      const shop = await db
        .prepare("SELECT * FROM shops WHERE id=?")
        .get(payment.shop_id);
      expires = nextExpiry(shop.expires_at);
      await db
        .prepare("UPDATE shops SET status='active',expires_at=? WHERE id=?")
        .run(expires, payment.shop_id);
    }
    await db
      .prepare(
        "UPDATE payments SET status=?,reviewed_at=CURRENT_TIMESTAMP,reviewer_id=? WHERE id=?",
      )
      .run(
        decision === "approve" ? "approved" : "rejected",
        user.id,
        payment.id,
      );
    await audit(
      user.id,
      `Pagamento #${payment.id} ${decision === "approve" ? "aprovado; validade " + expires : "recusado"}`,
    );
    return { ok: true, expires };
  });
}
export async function updateShopStatus(id, status, user) {
  if (!["suspended", "restore"].includes(status))
    fail(400, "Situação inválida.");
  await transaction(async (db) => {
    if (!(await db.prepare("SELECT id FROM shops WHERE id=?").get(id)))
      fail(404, "Barbearia não encontrada.");
    await db
      .prepare("UPDATE shops SET status=? WHERE id=?")
      .run(status === "restore" ? "active" : "suspended", id);
    await audit(user.id, `Barbearia #${id}: ${status}`);
  });
}
