import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { database, transaction } from "../database/connection.mjs";
import { applicationUrl, isPublicHttps } from "../config/environment.mjs";
import { decryptSecret, encryptSecret } from "../integrations/secrets.mjs";
import { asaasRequest, validAsaasId } from "../integrations/asaas.mjs";
import { cents, pixKey } from "../domain/shop-wallet.mjs";
import { fail } from "../http/errors.mjs";

export async function transferSecuritySettings(user, initialize = false) {
  if (user.role !== "admin")
    fail(403, "Configuração exclusiva do administrador.");
  const db = database();
  if (initialize)
    await transaction(async (tx) => {
      const row = await tx
        .prepare("SELECT transfer_auth_secret FROM payment_platform WHERE id=1")
        .get();
      if (!row) fail(409, "Configure a conta Asaas principal primeiro.");
      if (!row.transfer_auth_secret) {
        await tx
          .prepare(
            "UPDATE payment_platform SET transfer_auth_secret=? WHERE id=1",
          )
          .run(encryptSecret(randomBytes(32).toString("hex")));
        await tx
          .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
          .run(
            user.id,
            "Proteção de transferências preparada para configuração no Asaas",
          );
      }
    }, "transfer-security");
  const row = await db
    .prepare("SELECT transfer_auth_secret FROM payment_platform WHERE id=1")
    .get();
  const url = applicationUrl();
  return {
    configured: !!row?.transfer_auth_secret,
    url: isPublicHttps(url)
      ? `${url.origin}/api/webhooks/asaas/authorize-transfer`
      : null,
    token: row?.transfer_auth_secret
      ? decryptSecret(row.transfer_auth_secret)
      : null,
  };
}
const digest = (value) => createHash("sha256").update(value).digest();
export async function authorizeTransfer(token, body) {
  const db = database(),
    platform = await db
      .prepare(
        "SELECT environment,transfer_auth_secret FROM payment_platform WHERE id=1",
      )
      .get();
  if (
    !platform?.transfer_auth_secret ||
    typeof token !== "string" ||
    token.length > 200 ||
    !timingSafeEqual(
      digest(token),
      digest(decryptSecret(platform.transfer_auth_secret)),
    )
  )
    fail(401, "Autorização não autenticada.");
  const refused = {
    status: "REFUSED",
    refuseReason:
      "Operação não reconhecida ou divergente da confirmação do titular.",
  };
  if (body.type !== "TRANSFER" || !validAsaasId(body.transfer?.id))
    return refused;
  const candidates = await db
    .prepare(
      "SELECT t.*,c.api_secret FROM shop_transfers t JOIN shop_payment_connections c ON c.shop_id=t.shop_id AND c.environment=t.environment WHERE t.environment=? AND (t.provider_id=? OR t.external_reference=?) LIMIT 2",
    )
    .all(
      platform.environment,
      body.transfer.id,
      body.transfer.externalReference || "",
    );
  if (candidates.length !== 1) return refused;
  const row = candidates[0];
  if (
    !row.confirmed_at ||
    !row.confirmed_by ||
    ["prepared", "failed", "cancelled"].includes(row.state) ||
    (row.provider_id && row.provider_id !== body.transfer.id)
  )
    return refused;
  // Verify against the provider using this shop's credential, not just the incoming payload.
  const remote = await asaasRequest(
    {
      environment: row.environment,
      apiKey: decryptSecret(row.api_secret),
      managed: true,
    },
    `/transfers/${body.transfer.id}`,
  );
  const destination = JSON.parse(decryptSecret(row.destination_secret));
  let matches = false;
  try {
    matches =
      remote.id === body.transfer.id &&
      remote.externalReference === row.external_reference &&
      cents(remote.value) === row.amount_cents &&
      remote.operationType === "PIX" &&
      pixKey(destination.type, remote.bankAccount?.pixAddressKey).key ===
        destination.key &&
      cents(remote.transferFee ?? 0) <= row.estimated_fee_cents &&
      !["FAILED", "CANCELLED"].includes(remote.status);
  } catch {
    return refused;
  }
  if (!matches) return refused;
  if (!row.provider_id)
    await db
      .prepare(
        "UPDATE shop_transfers SET provider_id=? WHERE id=? AND provider_id IS NULL",
      )
      .run(remote.id, row.id);
  await db
    .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
    .run(
      row.confirmed_by,
      `Transferência conferida pela autorização externa: ${row.id}`,
    );
  return { status: "APPROVED" };
}
