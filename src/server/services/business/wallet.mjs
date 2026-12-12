import { randomUUID, createHash } from "node:crypto";
import { database, transaction } from "../../database/connection.mjs";
import { businessShop } from "./access.mjs";
import { asaasRequest, validAsaasId } from "../../integrations/asaas.mjs";
import { encryptSecret, decryptSecret } from "../../integrations/secrets.mjs";
import { verifyPassword } from "../../auth/password.mjs";
import { fail } from "../../http/errors.mjs";
import { validDate, localNow } from "../../domain/schedule.mjs";
import {
  cents,
  pixKey,
  pixLookupKey,
  sameHolder,
  maskedPixKey,
  transferState,
  safeReceiptUrl,
} from "../../domain/shop-wallet.mjs";

async function context(user, write = false) {
  // Subscription expiry must never prevent the account holder from accessing their funds.
  const shop = await businessShop(user);
  const row = await database()
    .prepare(
      "SELECT c.*,a.state AS activation_state FROM shop_payment_connections c LEFT JOIN payment_activations a ON a.shop_id=c.shop_id WHERE c.shop_id=?",
    )
    .get(shop.id);
  if (!row)
    fail(409, "Crie sua conta em Recebimentos para acessar o financeiro.");
  if (write && row.activation_state && row.activation_state !== "approved")
    fail(409, "Conclua a verificação da conta antes de transferir.");
  return {
    shop,
    conn: { ...row, apiKey: decryptSecret(row.api_secret), managed: true },
  };
}
function financialError(error) {
  if (
    error.providerCode === "insufficient_permission" ||
    error.providerStatus === 401 ||
    error.providerStatus === 403
  )
    fail(
      409,
      "A conexão financeira precisa ser atualizada pela equipe Agenbarber. Suas cobranças continuam preservadas.",
    );
  throw error;
}
async function request(conn, path, method = "GET", body) {
  try {
    return await asaasRequest(conn, path, method, body);
  } catch (e) {
    return financialError(e);
  }
}
async function passwordCheck(user, value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 200)
    fail(400, "Confirme sua senha de acesso ao Agenbarber.");
  const key = createHash("sha256")
    .update(`wallet-password:${user.id}`)
    .digest("hex");
  const count = await transaction(async (db) => {
    await db.prepare("DELETE FROM auth_limits WHERE until<?").run(Date.now());
    await db
      .prepare(
        "INSERT INTO auth_limits(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=auth_limits.count+1",
      )
      .run(key, Date.now() + 15 * 60e3);
    return (
      await db.prepare("SELECT count FROM auth_limits WHERE key=?").get(key)
    ).count;
  }, `wallet-auth:${user.id}`);
  if (count > 5)
    fail(429, "Muitas tentativas de confirmação. Aguarde 15 minutos.");
  const saved = await database()
    .prepare("SELECT password FROM users WHERE id=? AND role='owner'")
    .get(user.id);
  if (!saved || !verifyPassword(value, saved.password))
    fail(401, "Senha incorreta. Use sua senha de acesso ao Agenbarber.");
  await database().prepare("DELETE FROM auth_limits WHERE key=?").run(key);
}
function destinationDto(row) {
  if (!row) return null;
  const d = JSON.parse(decryptSecret(row.details_secret));
  return {
    version: row.version,
    key_type: d.type,
    key_masked: maskedPixKey(d.type, d.key),
    holder_name: d.owner.name,
    bank_name: d.bank_name,
    verified_at: row.verified_at,
  };
}
function transferDto(row) {
  const destination = JSON.parse(decryptSecret(row.destination_secret));
  return {
    id: row.id,
    amount_cents: row.amount_cents,
    estimated_fee_cents: row.estimated_fee_cents,
    fee_cents: row.fee_cents,
    net_cents: row.net_cents,
    state: row.state,
    holder_name: destination.owner.name,
    bank_name: destination.bank_name,
    key_type: destination.type,
    key_masked: maskedPixKey(destination.type, destination.key),
    created_at: row.created_at,
    updated_at: row.updated_at,
    expires: row.expires,
    receipt_url: row.receipt_url,
    awaiting_authorization: row.authorized === 0,
    environment: row.environment,
  };
}
async function verifiedDestination(conn, type, input) {
  const key = pixLookupKey(conn.environment, type, input);
  const [remote, holder] = await Promise.all([
    request(
      conn,
      `/pix/addressKeys/external?type=${key.type}&key=${encodeURIComponent(key.key)}`,
    ),
    request(conn, "/myAccount/commercialInfo/"),
  ]);
  if (!sameHolder(remote.owner, holder))
    fail(
      422,
      conn.environment === "sandbox"
        ? "A chave de teste do Asaas pertence a um titular diferente do cadastro desta conta. Ela não foi salva. Para testar a transferência, solicite ao suporte Asaas dados de homologação compatíveis com o titular desta subconta."
        : "A chave Pix precisa pertencer ao mesmo titular da conta de recebimentos. Confira o nome e o CPF/CNPJ no seu banco.",
    );
  const returned = pixKey(remote.type, remote.key);
  if (returned.type !== key.type || returned.key !== key.key)
    fail(502, "O Asaas retornou outra chave Pix. O destino não foi salvo.");
  return {
    ...key,
    owner: {
      name: String(remote.owner.name).slice(0, 160),
      cpfCnpj: String(remote.owner.cpfCnpj).slice(0, 30),
    },
    bank_name: String(
      remote.financialInstitution?.name ||
        remote.ispbName ||
        "Instituição do titular",
    ).slice(0, 160),
    ispb: String(remote.ispb || "").slice(0, 20),
  };
}
export async function savePixDestination(user, body) {
  const { shop, conn } = await context(user, true);
  const keyInput = pixLookupKey(conn.environment, body.key_type, body.key);
  await passwordCheck(user, body.password);
  // Each deliberate consultation is throttled independently from password verification.
  const key = `wallet-dict:${shop.id}`,
    now = Date.now();
  await transaction(async (db) => {
    await db
      .prepare("DELETE FROM auth_limits WHERE key=? AND until<?")
      .run(key, now);
    const prior = await db
      .prepare("SELECT count FROM auth_limits WHERE key=?")
      .get(key);
    if (prior?.count >= 4)
      fail(429, "Aguarde um minuto antes de conferir outra chave Pix.");
    await db
      .prepare(
        "INSERT INTO auth_limits(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=auth_limits.count+1",
      )
      .run(key, now + 60000);
  }, `wallet-dict:${shop.id}`);
  const details = await verifiedDestination(conn, keyInput.type, keyInput.key);
  await transaction(async (db) => {
    await db
      .prepare(
        "INSERT INTO shop_pix_destinations(shop_id,environment,version,details_secret,updated_by) VALUES(?,?,?,?,?) ON CONFLICT(shop_id) DO UPDATE SET environment=excluded.environment,version=excluded.version,details_secret=excluded.details_secret,updated_by=excluded.updated_by,verified_at=CURRENT_TIMESTAMP",
      )
      .run(
        shop.id,
        conn.environment,
        randomUUID(),
        encryptSecret(JSON.stringify(details)),
        user.id,
      );
    await db
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(user.id, `Destino Pix conferido e atualizado: barbearia ${shop.id}`);
  }, `wallet:${shop.id}`);
  return destinationDto(
    await database()
      .prepare("SELECT * FROM shop_pix_destinations WHERE shop_id=?")
      .get(shop.id),
  );
}
export async function walletOverview(user) {
  const shop = await businessShop(user),
    db = database();
  const connection = await db
    .prepare(
      "SELECT c.*,a.state AS activation_state FROM shop_payment_connections c LEFT JOIN payment_activations a ON a.shop_id=c.shop_id WHERE c.shop_id=?",
    )
    .get(shop.id);
  if (!connection)
    return {
      connected: false,
      access: "not_connected",
      balance_cents: null,
      destination: null,
      transfers: [],
    };
  const conn = {
    ...connection,
    apiKey: decryptSecret(connection.api_secret),
    managed: true,
  };
  const [balance, permission] = await Promise.allSettled([
    asaasRequest(conn, "/finance/balance"),
    asaasRequest(conn, "/transfers?limit=1"),
  ]);
  const access =
    balance.status === "fulfilled" && permission.status === "fulfilled"
      ? "ready"
      : [balance, permission].some(
            (r) =>
              r.status === "rejected" &&
              [401, 403].includes(r.reason.providerStatus),
          )
        ? "permissions_required"
        : "unavailable";
  const destination = await db
    .prepare(
      "SELECT * FROM shop_pix_destinations WHERE shop_id=? AND environment=?",
    )
    .get(shop.id, conn.environment);
  const rows = await db
    .prepare(
      "SELECT * FROM shop_transfers WHERE shop_id=? AND environment=? AND state<>'prepared' ORDER BY created_at DESC LIMIT 50",
    )
    .all(shop.id, conn.environment);
  return {
    connected: true,
    environment: conn.environment,
    access,
    approved: !conn.activation_state || conn.activation_state === "approved",
    balance_cents:
      balance.status === "fulfilled" ? cents(balance.value.balance) : null,
    checked_at: new Date().toISOString(),
    destination: destinationDto(destination),
    transfers: rows.map(transferDto),
    unresolved: rows.some((r) => ["sending", "uncertain"].includes(r.state)),
  };
}
export async function walletStatement(user, query = {}) {
  const { conn } = await context(user);
  const finish = query.finish || localNow().slice(0, 10),
    start = query.start || finish.slice(0, 7) + "-01";
  validDate(start);
  validDate(finish);
  if (start > finish || Date.parse(finish) - Date.parse(start) > 366 * 86400e3)
    fail(400, "Escolha um período de até 12 meses para o extrato.");
  const offset = Number(query.offset || 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000)
    fail(400, "Página do extrato inválida.");
  const remote = await request(
    conn,
    `/financialTransactions?startDate=${start}&finishDate=${finish}&offset=${offset}&limit=20&order=desc`,
  );
  if (!Array.isArray(remote.data))
    fail(502, "O Asaas não retornou o extrato esperado.");
  return {
    start,
    finish,
    offset,
    has_more: !!remote.hasMore,
    items: remote.data.map((r) => ({
      id: String(r.id).slice(0, 200),
      date: String(r.date).slice(0, 10),
      description: String(r.description || "Movimentação financeira").slice(
        0,
        300,
      ),
      type: String(r.type).slice(0, 100),
      value_cents: cents(r.value),
      balance_cents: cents(r.balance),
    })),
  };
}
async function estimatedFee(conn) {
  const remote = await request(conn, "/myAccount/fees"),
    pix = remote.transfer?.pix;
  if (!pix || typeof pix.feeValue !== "number")
    fail(
      502,
      "Não foi possível conferir a tarifa de transferência. Tente novamente em instantes.",
    );
  // Maximum contractual fee; free monthly allowances can reduce the effective amount.
  return Math.max(0, cents(pix.feeValue));
}
export async function prepareTransfer(user, body) {
  const { shop, conn } = await context(user, true),
    db = database();
  if (
    !Number.isSafeInteger(body.amount_cents) ||
    body.amount_cents < 1 ||
    body.amount_cents > 100000000
  )
    fail(400, "Informe um valor válido para transferir.");
  const destination = await db
    .prepare(
      "SELECT * FROM shop_pix_destinations WHERE shop_id=? AND environment=?",
    )
    .get(shop.id, conn.environment);
  if (!destination)
    fail(409, "Cadastre e confira sua chave Pix antes de transferir.");
  const [balance, fee] = await Promise.all([
    request(conn, "/finance/balance"),
    estimatedFee(conn),
  ]);
  if (body.amount_cents > cents(balance.balance))
    fail(409, "O valor ultrapassa seu saldo disponível.");
  if (body.amount_cents <= fee)
    fail(400, "Escolha um valor maior que a tarifa máxima da transferência.");
  const id = randomUUID();
  await transaction(async (tx) => {
    if (
      await tx
        .prepare(
          "SELECT id FROM shop_transfers WHERE shop_id=? AND environment=? AND state IN ('sending','uncertain') LIMIT 1",
        )
        .get(shop.id, conn.environment)
    )
      fail(
        409,
        "Confira a transferência em andamento antes de solicitar outra.",
      );
    await tx
      .prepare(
        "INSERT INTO shop_transfers(id,shop_id,environment,destination_version,destination_secret,amount_cents,estimated_fee_cents,external_reference,expires) VALUES(?,?,?,?,?,?,?,?,?)",
      )
      .run(
        id,
        shop.id,
        conn.environment,
        destination.version,
        destination.details_secret,
        body.amount_cents,
        fee,
        `agenbarber-transfer-${id}`,
        Date.now() + 5 * 60e3,
      );
  }, `wallet:${shop.id}`);
  return transferDto(
    await db.prepare("SELECT * FROM shop_transfers WHERE id=?").get(id),
  );
}
async function storeTransfer(conn, remote, row) {
  if (!remote || !validAsaasId(remote.id))
    fail(
      502,
      "O Asaas não retornou a identificação da transferência. Consulte a situação antes de repetir.",
    );
  const d = JSON.parse(decryptSecret(row.destination_secret));
  if (
    remote.externalReference !== row.external_reference ||
    cents(remote.value) !== row.amount_cents ||
    remote.operationType !== "PIX" ||
    !remote.bankAccount?.pixAddressKey ||
    pixKey(d.type, remote.bankAccount.pixAddressKey).key !== d.key
  )
    fail(
      409,
      "O retorno da transferência precisa de conferência. Nenhuma nova solicitação será enviada automaticamente.",
    );
  const fee = remote.transferFee == null ? null : cents(remote.transferFee),
    net = remote.netValue == null ? null : cents(remote.netValue);
  if ((fee !== null && fee < 0) || (net !== null && net < 0))
    fail(502, "O Asaas retornou valores de transferência inválidos.");
  return await transaction(async (db) => {
    const latest = await db
      .prepare("SELECT * FROM shop_transfers WHERE id=?")
      .get(row.id);
    if (latest.state === "done" && transferState(remote) !== "done")
      return transferDto(latest);
    await db
      .prepare(
        "UPDATE shop_transfers SET provider_id=?,state=?,fee_cents=?,net_cents=?,authorized=?,receipt_url=?,provider_checked=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
      .run(
        remote.id,
        transferState(remote),
        fee,
        net,
        remote.authorized === false ? 0 : 1,
        safeReceiptUrl(remote.transactionReceiptUrl),
        Date.now(),
        row.id,
      );
    return transferDto(
      await db.prepare("SELECT * FROM shop_transfers WHERE id=?").get(row.id),
    );
  }, `wallet:${row.shop_id}`);
}
export async function confirmTransfer(user, id, body) {
  const { shop, conn } = await context(user, true),
    db = database();
  await passwordCheck(user, body.password);
  let row = await db
    .prepare(
      "SELECT * FROM shop_transfers WHERE id=? AND shop_id=? AND environment=?",
    )
    .get(id, shop.id, conn.environment);
  if (!row) fail(404, "Transferência não encontrada.");
  if (row.state !== "prepared") return transferDto(row); // Same intent is never posted twice.
  if (row.expires <= Date.now())
    fail(409, "A confirmação expirou. Confira o valor novamente.");
  const destination = await db
    .prepare(
      "SELECT * FROM shop_pix_destinations WHERE shop_id=? AND environment=?",
    )
    .get(shop.id, conn.environment);
  if (!destination || destination.version !== row.destination_version)
    fail(409, "Sua chave Pix foi alterada. Confira o destino novamente.");
  const d = JSON.parse(decryptSecret(row.destination_secret));
  await verifiedDestination(conn, d.type, d.key);
  const [balance, fee, status] = await Promise.all([
    request(conn, "/finance/balance"),
    estimatedFee(conn),
    request(conn, "/myAccount/status"),
  ]);
  if (status.general !== "APPROVED")
    fail(409, "A conta precisa estar aprovada no Asaas para transferir.");
  if (row.amount_cents > cents(balance.balance))
    fail(409, "Seu saldo mudou. Confira o valor antes de transferir.");
  if (fee > row.estimated_fee_cents)
    fail(409, "A tarifa mudou. Confira os valores novamente.");
  row = await transaction(async (tx) => {
    const latest = await tx
      .prepare("SELECT * FROM shop_transfers WHERE id=?")
      .get(id);
    if (latest.state !== "prepared") return null;
    const currentDestination = await tx
      .prepare("SELECT version FROM shop_pix_destinations WHERE shop_id=?")
      .get(shop.id);
    if (
      latest.expires <= Date.now() ||
      currentDestination?.version !== latest.destination_version
    )
      fail(
        409,
        "A confirmação expirou ou o destino mudou. Confira a transferência novamente.",
      );
    if (
      await tx
        .prepare(
          "SELECT id FROM shop_transfers WHERE shop_id=? AND environment=? AND state IN ('sending','uncertain') AND id<>? LIMIT 1",
        )
        .get(shop.id, conn.environment, id)
    )
      fail(
        409,
        "Existe uma transferência em conferência. Consulte a situação antes de continuar.",
      );
    await tx
      .prepare(
        "UPDATE shop_transfers SET state='sending',confirmed_by=?,confirmed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
      .run(user.id, id);
    await tx
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(user.id, `Transferência Pix confirmada: ${id}`);
    return latest;
  }, `wallet:${shop.id}`);
  if (!row)
    return transferDto(
      await db.prepare("SELECT * FROM shop_transfers WHERE id=?").get(id),
    );
  try {
    const remote = await asaasRequest(conn, "/transfers", "POST", {
      value: row.amount_cents / 100,
      pixAddressKey: d.key,
      pixAddressKeyType: d.type,
      operationType: "PIX",
      externalReference: row.external_reference,
      description: "Transferência de saldo da barbearia",
    });
    return await storeTransfer(conn, remote, row);
  } catch (error) {
    await db
      .prepare(
        "UPDATE shop_transfers SET state=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='sending'",
      )
      .run(error.providerRejected ? "failed" : "uncertain", id);
    if (error.providerRejected) return financialError(error);
    fail(
      502,
      "A solicitação está em conferência. Consulte a situação; ela não será reenviada para evitar duplicidade.",
    );
  }
}
async function reconcile(conn, row) {
  if (row.provider_id)
    return await storeTransfer(
      conn,
      await request(conn, `/transfers/${row.provider_id}`),
      row,
    );
  if (!["sending", "uncertain"].includes(row.state)) return transferDto(row);
  // No retry of a money movement after an inconclusive response. Search for its reference.
  const found = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const list = await request(conn, `/transfers?offset=${offset}&limit=100`);
    if (!Array.isArray(list.data))
      fail(502, "Não foi possível conferir a transferência.");
    found.push(
      ...list.data.filter(
        (t) => t.externalReference === row.external_reference,
      ),
    );
    if (!list.hasMore) break;
    if (offset === 900)
      fail(
        409,
        "A transferência precisa de conferência pela equipe. Nenhuma solicitação será repetida.",
      );
  }
  if (found.length !== 1)
    fail(
      409,
      "A transferência ainda está em conferência no Asaas. Não solicite outra; tente consultar novamente mais tarde.",
    );
  return await storeTransfer(conn, found[0], row);
}
export async function refreshTransfer(user, id) {
  const { shop, conn } = await context(user);
  const row = await database()
    .prepare(
      "SELECT * FROM shop_transfers WHERE id=? AND shop_id=? AND environment=?",
    )
    .get(id, shop.id, conn.environment);
  if (!row) fail(404, "Transferência não encontrada.");
  if (row.provider_checked && Date.now() - row.provider_checked < 10000)
    return transferDto(row);
  return await reconcile(conn, row);
}
export async function receiveTransferEvent(conn, shopId, payload) {
  if (!validAsaasId(payload?.id)) return;
  const remote = await request(conn, `/transfers/${payload.id}`);
  const row = await database()
    .prepare(
      "SELECT * FROM shop_transfers WHERE shop_id=? AND environment=? AND (provider_id=? OR external_reference=?)",
    )
    .get(shopId, conn.environment, remote.id, remote.externalReference || "");
  if (row && row.confirmed_at) await storeTransfer(conn, remote, row);
}
