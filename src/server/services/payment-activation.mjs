import { randomBytes, createHash } from "node:crypto";
import { database, transaction } from "../database/connection.mjs";
import { encryptSecret, decryptSecret } from "../integrations/secrets.mjs";
import { asaasRequest } from "../integrations/asaas.mjs";
import { businessShop } from "./business/access.mjs";
import { fail } from "../http/errors.mjs";
import { applicationUrl, isPublicHttps } from "../config/environment.mjs";
import { text, integer } from "./business/validation.mjs";
import {
  financialPermissions,
  transferEvents,
} from "../domain/shop-wallet.mjs";
import {
  activationProfile,
  activationState,
  activationConsentVersion,
  activationEvents,
  activationDocumentLink,
} from "../domain/payment-activation.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const rowFor = async (shopId) =>
  await database()
    .prepare("SELECT * FROM payment_activations WHERE shop_id=?")
    .get(shopId);
function admin(user) {
  if (user?.role !== "admin") fail(403, "Área exclusiva do administrador.");
}
async function platform() {
  return await database()
    .prepare("SELECT * FROM payment_platform WHERE id=1")
    .get();
}
function callback(slug) {
  try {
    const url = applicationUrl();
    if (!isPublicHttps(url)) return null;
    return `${url.origin}/api/webhooks/asaas/${encodeURIComponent(slug)}`;
  } catch {
    return null;
  }
}
async function rootConnection(row) {
  row ??= await platform();
  if (!row?.enabled || !row.baas_confirmed)
    fail(
      503,
      "A ativação dos recebimentos ainda está sendo preparada pelo Agenbarber. Você pode salvar seu cadastro e continuar depois.",
    );
  return {
    environment: row.environment,
    apiKey: decryptSecret(row.api_secret),
  };
}
export async function platformPaymentSettings(user) {
  admin(user);
  const row = await platform();
  return {
    configured: !!row,
    environment: row?.environment || "sandbox",
    enabled: !!row?.enabled,
    baas_confirmed: !!row?.baas_confirmed,
    account_name: row?.account_name || null,
    callback_ready: !!callback("exemplo"),
    updated_at: row?.updated_at || null,
    activations: await database()
      .prepare(
        "SELECT a.shop_id,a.state,a.environment,a.provider_id,a.error_code,a.updated_at,a.wallet_enabled,s.name AS shop_name FROM payment_activations a JOIN shops s ON s.id=a.shop_id ORDER BY a.updated_at DESC LIMIT 100",
      )
      .all(),
  };
}
export async function configurePaymentPlatform(user, body) {
  admin(user);
  if (!["sandbox", "production"].includes(body.environment))
    fail(400, "Escolha o ambiente Asaas.");
  if (body.baas_confirmed !== true)
    fail(
      400,
      "Confirme a habilitação do BaaS com o Asaas antes de liberar os cadastros.",
    );
  const previous = await platform(),
    environment = body.environment;
  if (
    previous &&
    previous.environment !== environment &&
    (await database()
      .prepare(
        "SELECT shop_id FROM payment_activations WHERE state<>'draft' LIMIT 1",
      )
      .get())
  )
    fail(
      409,
      "Há ativações neste ambiente. Preserve o ambiente para manter o financeiro.",
    );
  const apiKey = body.api_key
    ? text(body.api_key, "a chave da conta empresarial", 20, 1000)
    : previous && previous.environment === environment
      ? decryptSecret(previous.api_secret)
      : "";
  if (!apiKey) fail(400, "Informe a chave da conta empresarial do Agenbarber.");
  const encrypted = encryptSecret(apiKey);
  const conn = { environment, apiKey };
  const info = await asaasRequest(conn, "/myAccount/commercialInfo/");
  const document = String(info.cpfCnpj || "")
    .replace(/[.\s/-]/g, "")
    .toUpperCase();
  if (!/^[A-Z0-9]{12}\d{2}$/.test(document))
    fail(
      422,
      "A conta principal do Agenbarber precisa ser empresarial, com CNPJ.",
    );
  await asaasRequest(conn, "/accounts?limit=1");
  await transaction(async (db) => {
    if (
      (await db
        .prepare(
          "SELECT shop_id FROM payment_activations WHERE state<>'draft' LIMIT 1",
        )
        .get()) &&
      previous &&
      (previous.environment !== environment ||
        previous.document_hash !== hash(document))
    )
      fail(
        409,
        "Há ativações vinculadas a esta conta. Preserve a conta e o ambiente; a chave pode ser renovada.",
      );
    await db
      .prepare(
        `INSERT INTO payment_platform(id,environment,api_secret,account_name,document_hash,enabled,baas_confirmed) VALUES(1,?,?,?,?,?,1)
      ON CONFLICT(id) DO UPDATE SET environment=excluded.environment,api_secret=excluded.api_secret,account_name=excluded.account_name,document_hash=excluded.document_hash,enabled=excluded.enabled,baas_confirmed=1,updated_at=CURRENT_TIMESTAMP`,
      )
      .run(
        environment,
        encrypted,
        String(info.companyName || info.name || "Conta empresarial").slice(
          0,
          120,
        ),
        hash(document),
        body.enabled === true ? 1 : 0,
      );
    await db
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(user.id, "Configuração da ativação de recebimentos atualizada");
  });
  return await platformPaymentSettings(user);
}

async function dto(shop) {
  const row = await rowFor(shop.id),
    root = await platform();
  const legacy = await database()
    .prepare("SELECT environment FROM shop_payment_connections WHERE shop_id=?")
    .get(shop.id);
  const details = row?.details_secret
    ? JSON.parse(decryptSecret(row.details_secret))
    : {};
  return {
    state: row?.state || (legacy ? "connected" : "not_started"),
    mode: row ? "guided" : legacy ? "existing" : "guided",
    available:
      !!root?.enabled && !!root?.baas_confirmed && !!callback(shop.slug),
    environment:
      row?.environment || legacy?.environment || root?.environment || "sandbox",
    profile: row ? JSON.parse(decryptSecret(row.profile_secret)) : {},
    step: row?.step || 0,
    documents: (details.documents || []).map((doc) => ({
      ...doc,
      ...activationDocumentLink(doc.url, doc.url_expires_at),
    })),
    checks: details.checks || null,
    checked_at: row?.checked_at || null,
    retry_after: row?.submitted_at
      ? Math.max(
          0,
          Math.ceil((Date.parse(row.submitted_at) + 15000 - Date.now()) / 1000),
        )
      : 0,
    needs_support:
      ["uncertain", "creating"].includes(row?.state) &&
      (!row.submitted_at || Date.now() - Date.parse(row.submitted_at) > 30000),
    error_code: row?.error_code || null,
    consent_version: activationConsentVersion,
  };
}
export async function paymentActivation(user) {
  return await dto(await businessShop(user));
}
export async function activationAllowsPayments(shopId) {
  const row = await rowFor(shopId);
  return !row || row.state === "approved";
}
export async function assertPaymentActivation(shopId) {
  if (!(await activationAllowsPayments(shopId)))
    fail(
      409,
      "Os pagamentos online estão aguardando a regularização da conta da barbearia. Combine o pagamento no local.",
    );
}
export async function saveActivationDraft(user, body) {
  const shop = await businessShop(user, true),
    profile = activationProfile(body.profile),
    step = integer(body.step ?? 0, "a etapa", 0, 2);
  const secret = encryptSecret(JSON.stringify(profile));
  await transaction(async (db) => {
    const row = await rowFor(shop.id);
    if (row && row.state !== "draft")
      fail(
        409,
        "Seu cadastro já foi enviado. Confira as etapas de verificação.",
      );
    if (
      !row &&
      (await db
        .prepare("SELECT shop_id FROM shop_payment_connections WHERE shop_id=?")
        .get(shop.id))
    )
      fail(
        409,
        "Sua conta já está conectada. Fale com o suporte para alterar a ativação.",
      );
    await db
      .prepare(
        "INSERT INTO payment_activations(shop_id,profile_secret,step) VALUES(?,?,?) ON CONFLICT(shop_id) DO UPDATE SET profile_secret=excluded.profile_secret,step=excluded.step,updated_at=CURRENT_TIMESTAMP",
      )
      .run(shop.id, secret, step);
  }, `shop:${shop.id}`);
  return await dto(shop);
}

async function storeConnection(db, row, apiKey) {
  const token = decryptSecret(row.webhook_secret);
  await db
    .prepare(
      "INSERT INTO shop_payment_connections(shop_id,environment,api_secret,webhook_secret,webhook_hash) VALUES(?,?,?,?,?)",
    )
    .run(
      row.shop_id,
      row.environment,
      encryptSecret(apiKey),
      row.webhook_secret,
      hash(token),
    );
}
export async function submitPaymentActivation(user, body) {
  const shop = await businessShop(user, true),
    root = await platform(),
    conn = await rootConnection(root),
    url = callback(shop.slug);
  if (!url)
    fail(
      503,
      "A ativação estará disponível quando o endereço público do Agenbarber estiver pronto. Seu cadastro pode ficar salvo.",
    );
  if (
    body.consent !== true ||
    body.consent_version !== activationConsentVersion
  )
    fail(400, "Confirme os dados e a autorização para iniciar a ativação.");
  const row = await transaction(async (db) => {
    const row = await rowFor(shop.id);
    if (!row)
      fail(400, "Preencha seu cadastro antes de ativar os recebimentos.");
    if (row.state !== "draft")
      fail(
        409,
        "Já existe uma solicitação em andamento. Consulte a situação para continuar.",
      );
    if (
      await db
        .prepare("SELECT shop_id FROM shop_payment_connections WHERE shop_id=?")
        .get(shop.id)
    )
      fail(409, "Já existe uma conta de recebimentos conectada.");
    const profile = activationProfile(
        JSON.parse(decryptSecret(row.profile_secret)),
        true,
      ),
      docHash = hash(profile.document);
    if (
      await db
        .prepare(
          "SELECT shop_id FROM payment_activations WHERE environment=? AND document_hash=? AND state<>'draft' AND shop_id<>?",
        )
        .get(conn.environment, docHash, shop.id)
    )
      fail(
        409,
        "Este titular já possui uma ativação em andamento. Fale com o suporte do Agenbarber.",
      );
    const submitted = new Date().toISOString();
    await db
      .prepare(
        "UPDATE payment_activations SET state='creating',environment=?,document_hash=?,profile_secret=?,webhook_secret=?,submitted_at=?,terms_version=?,consented_at=?,consented_by=?,error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE shop_id=?",
      )
      .run(
        conn.environment,
        docHash,
        encryptSecret(JSON.stringify(profile)),
        encryptSecret(randomBytes(32).toString("hex")),
        submitted,
        activationConsentVersion,
        submitted,
        user.id,
        shop.id,
      );
    return await rowFor(shop.id);
  }, `shop:${shop.id}`);
  const profile = JSON.parse(decryptSecret(row.profile_secret));
  let remote;
  try {
    remote = await asaasRequest(conn, "/accounts", "POST", {
      name: profile.name,
      email: profile.email,
      cpfCnpj: profile.document,
      mobilePhone: profile.phone,
      incomeValue: Number(profile.income),
      address: profile.address,
      addressNumber: profile.address_number,
      complement: profile.complement,
      province: profile.province,
      postalCode: profile.postal_code,
      ...(profile.person_type === "individual"
        ? { birthDate: profile.birthday }
        : { companyType: profile.company_type }),
      accessTokenConfig: {
        name: "Agenbarber · recebimentos",
        permissions: [
          { name: "CUSTOMER", scope: "READ_WRITE" },
          { name: "PAYMENT", scope: "READ_WRITE" },
          { name: "SUBSCRIPTION", scope: "READ_WRITE" },
          { name: "ACCOUNT_INFO", scope: "READ_WRITE" },
          { name: "ACCOUNT_DOCUMENT", scope: "READ" },
          ...financialPermissions,
        ],
      },
      webhooks: [
        {
          name: "Agenbarber · recebimentos",
          url,
          email: profile.email,
          sendType: "SEQUENTIALLY",
          interrupted: false,
          enabled: true,
          apiVersion: 3,
          authToken: decryptSecret(row.webhook_secret),
          events: [
            "PAYMENT_CREATED",
            "PAYMENT_UPDATED",
            "PAYMENT_CONFIRMED",
            "PAYMENT_RECEIVED",
            "PAYMENT_OVERDUE",
            "PAYMENT_DELETED",
            "PAYMENT_REFUNDED",
            "PAYMENT_CHARGEBACK_REQUESTED",
            "PAYMENT_CHARGEBACK_DISPUTE",
            "PAYMENT_AWAITING_CHARGEBACK_REVERSAL",
            "SUBSCRIPTION_INACTIVATED",
            "SUBSCRIPTION_DELETED",
            ...activationEvents,
            ...transferEvents,
          ],
        },
      ],
    });
  } catch (error) {
    await database()
      .prepare(
        "UPDATE payment_activations SET state=?,error_code=?,updated_at=CURRENT_TIMESTAMP WHERE shop_id=? AND state='creating'",
      )
      .run(
        error.providerRejected ? "draft" : "uncertain",
        error.providerRejected ? "provider_rejected" : "creation_uncertain",
        shop.id,
      );
    fail(
      error.providerRejected ? 422 : 502,
      error.providerRejected
        ? "O Asaas não aceitou o cadastro. Confira os dados informados; se persistir, fale com o suporte do Agenbarber."
        : "Sua solicitação precisa ser conferida pelo suporte. Ela não será reenviada para evitar criar outra conta.",
    );
  }
  const apiKey = remote?.apiKey || remote?.accessToken?.apiKey;
  if (
    typeof remote?.id !== "string" ||
    !/^[A-Za-z0-9_-]{10,100}$/.test(remote.id) ||
    typeof apiKey !== "string" ||
    apiKey.length < 20 ||
    typeof remote.walletId !== "string"
  ) {
    // Preserve any recoverable credential even when the provider changes its response.
    const recovery =
      typeof apiKey === "string"
        ? encryptSecret(JSON.stringify({ apiKey }))
        : null;
    await database()
      .prepare(
        "UPDATE payment_activations SET state='uncertain',provider_id=?,details_secret=?,error_code='invalid_creation_response' WHERE shop_id=?",
      )
      .run(
        typeof remote?.id === "string" ? remote.id.slice(0, 100) : null,
        recovery,
        shop.id,
      );
    fail(
      502,
      "O Asaas recebeu a solicitação, mas precisamos conferir a ativação. Fale com o suporte do Agenbarber.",
    );
  }
  await transaction(async (db) => {
    await storeConnection(db, row, apiKey);
    await db
      .prepare(
        "UPDATE payment_activations SET state='pending',provider_id=?,wallet_id=?,wallet_enabled=1,updated_at=CURRENT_TIMESTAMP WHERE shop_id=?",
      )
      .run(remote.id, remote.walletId, shop.id);
    await db
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(
        user.id,
        `Ativação de recebimentos solicitada: barbearia ${shop.id}`,
      );
  }, `shop:${shop.id}`);
  return await dto(shop);
}

async function syncActivation(shopId) {
  const db = database(),
    row = await rowFor(shopId);
  if (
    !row?.provider_id ||
    ["draft", "uncertain", "creating"].includes(row.state)
  )
    fail(
      409,
      "Seu cadastro ainda não está pronto para consulta. Fale com o suporte se precisar de ajuda.",
    );
  if (row.checking_until > Date.now())
    fail(429, "A situação está sendo conferida. Aguarde alguns instantes.");
  const locked = await db
    .prepare(
      "UPDATE payment_activations SET checking_until=? WHERE shop_id=? AND checking_until<=?",
    )
    .run(Date.now() + 45000, shopId, Date.now());
  if (!locked.rowCount) fail(429, "A situação está sendo conferida.");
  try {
    const saved = await db
      .prepare("SELECT * FROM shop_payment_connections WHERE shop_id=?")
      .get(shopId);
    const conn = {
      environment: saved.environment,
      apiKey: decryptSecret(saved.api_secret),
      managed: true,
    };
    const canReadDocs = Date.now() - Date.parse(row.submitted_at) >= 15000;
    const info = await asaasRequest(conn, "/myAccount/commercialInfo/");
    if (
      hash(
        String(info.cpfCnpj || "")
          .replace(/[.\s/-]/g, "")
          .toUpperCase(),
      ) !== row.document_hash
    )
      fail(
        502,
        "Não foi possível confirmar o titular da conta de recebimentos.",
      );
    if (info.commercialInfoExpiration?.isExpired === true) {
      await db
        .prepare(
          "UPDATE payment_activations SET state='needs_update',checked_at=?,updated_at=CURRENT_TIMESTAMP WHERE shop_id=?",
        )
        .run(new Date().toISOString(), shopId);
      return;
    }
    const [status, documentList] = await Promise.all([
      asaasRequest(conn, "/myAccount/status"),
      canReadDocs
        ? asaasRequest(conn, "/myAccount/documents")
        : Promise.resolve({ data: [] }),
    ]);
    const state = activationState(
      status,
      info.commercialInfoExpiration?.isExpired === true,
    );
    const known = ["APPROVED", "AWAITING_APPROVAL", "PENDING", "REJECTED"];
    const checks = Object.fromEntries(
      ["general", "commercialInfo", "bankAccountInfo", "documentation"].map(
        (key) => [key, known.includes(status[key]) ? status[key] : "PENDING"],
      ),
    );
    const documents = Array.isArray(documentList.data)
      ? documentList.data.slice(0, 30).map((doc) => ({
          id: String(doc.id || "").slice(0, 100),
          name: String(
            doc.title || doc.description || "Identificação do titular",
          ).slice(0, 160),
          status: [
            "APPROVED",
            "AWAITING_APPROVAL",
            "PENDING",
            "REJECTED",
            "NOT_SENT",
          ].includes(doc.status)
            ? doc.status
            : "PENDING",
          ...activationDocumentLink(
            doc.onboardingUrl,
            doc.onboardingUrlExpirationDate,
          ),
        }))
      : [];
    await db
      .prepare(
        "UPDATE payment_activations SET state=?,details_secret=?,checked_at=?,error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE shop_id=?",
      )
      .run(
        state,
        encryptSecret(JSON.stringify({ checks, documents })),
        new Date().toISOString(),
        shopId,
      );
  } finally {
    await db
      .prepare(
        "UPDATE payment_activations SET checking_until=0 WHERE shop_id=?",
      )
      .run(shopId);
  }
}
export async function refreshPaymentActivation(user) {
  const shop = await businessShop(user, true),
    row = await rowFor(shop.id);
  if (row?.checked_at && Date.now() - Date.parse(row.checked_at) < 10000)
    return await dto(shop);
  await syncActivation(shop.id);
  return await dto(shop);
}
export async function reconcileActivationEvent(shopId, body) {
  const row = await rowFor(shopId);
  if (!row) return;
  if (body.account?.id && body.account.id !== row.provider_id)
    fail(409, "A notificação pertence a outra conta.");
  await syncActivation(shopId);
}

export async function updateActivationProfile(user, body) {
  const shop = await businessShop(user, true),
    row = await rowFor(shop.id);
  if (!row || !["needs_update", "rejected", "pending"].includes(row.state))
    fail(409, "Seu cadastro não possui uma atualização pendente.");
  if (body.consent !== true) fail(400, "Confirme a atualização dos dados.");
  const profile = activationProfile(body.profile, true);
  if (hash(profile.document) !== row.document_hash)
    fail(400, "O titular da conta não pode ser alterado por esta etapa.");
  const saved = await database()
    .prepare("SELECT * FROM shop_payment_connections WHERE shop_id=?")
    .get(shop.id);
  const conn = {
    environment: saved.environment,
    apiKey: decryptSecret(saved.api_secret),
  };
  const current = await asaasRequest(conn, "/myAccount/commercialInfo/");
  if (
    hash(
      String(current.cpfCnpj || "")
        .replace(/[.\s/-]/g, "")
        .toUpperCase(),
    ) !== row.document_hash
  )
    fail(409, "Não foi possível confirmar o titular da conta.");
  const original = JSON.parse(decryptSecret(row.profile_secret));
  for (const key of ["name", "person_type", "birthday", "company_type"])
    profile[key] = original[key];
  const fields = [
    "personType",
    "cpfCnpj",
    "birthDate",
    "companyType",
    "companyName",
    "taxRegime",
    "email",
    "phone",
    "mobilePhone",
    "site",
    "postalCode",
    "address",
    "addressNumber",
    "complement",
    "province",
    "incomeValue",
  ];
  const payload = Object.fromEntries(
    fields
      .filter((key) => current[key] !== undefined)
      .map((key) => [key, current[key]]),
  );
  Object.assign(payload, {
    incomeValue: Number(profile.income),
    email: profile.email,
    mobilePhone: profile.phone,
    postalCode: profile.postal_code,
    address: profile.address,
    addressNumber: profile.address_number,
    complement: profile.complement,
    province: profile.province,
  });
  await asaasRequest(conn, "/myAccount/commercialInfo/", "POST", payload);
  await database()
    .prepare(
      "UPDATE payment_activations SET profile_secret=?,state='pending',checked_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE shop_id=?",
    )
    .run(encryptSecret(JSON.stringify(profile)), shop.id);
  await syncActivation(shop.id);
  return await dto(shop);
}

export async function upgradeWalletConnection(user, shopId, body) {
  admin(user);
  if (body.confirm !== true)
    fail(400, "Confirme a preparação do financeiro desta barbearia.");
  shopId = integer(shopId, "a barbearia", 1, Number.MAX_SAFE_INTEGER);
  const row = await rowFor(shopId),
    root = await rootConnection();
  if (
    !row?.provider_id ||
    !["approved", "pending", "needs_update"].includes(row.state)
  )
    fail(409, "Conclua a criação da conta antes de preparar o financeiro.");
  if (row.environment !== root.environment)
    fail(409, "Confira o ambiente da conta.");
  const db = database();
  const linked = await asaasRequest(root, `/accounts/${row.provider_id}`);
  if (linked.id !== row.provider_id || linked.walletId !== row.wallet_id)
    fail(409, "A conta precisa de conferência antes de atualizar a conexão.");
  let apiKey = body.api_key
    ? text(body.api_key, "a chave financeira da subconta", 20, 1000)
    : row.wallet_key_secret
      ? decryptSecret(row.wallet_key_secret)
      : null;
  if (!apiKey) {
    await transaction(async (tx) => {
      const current = await rowFor(shopId);
      if (current.wallet_key_creating)
        fail(
          409,
          "A geração da credencial está em conferência. Confira no Asaas e utilize a credencial recuperada; uma nova chave não será criada automaticamente.",
        );
      await tx
        .prepare(
          "UPDATE payment_activations SET wallet_key_creating=? WHERE shop_id=?",
        )
        .run(Date.now(), shopId);
    }, `wallet:${shopId}`);
    let created;
    try {
      created = await asaasRequest(
        root,
        `/accounts/${row.provider_id}/accessTokens`,
        "POST",
        {
          name: "Agenbarber · recebimentos e transferências",
          permissions: [
            { name: "CUSTOMER", scope: "READ_WRITE" },
            { name: "PAYMENT", scope: "READ_WRITE" },
            { name: "SUBSCRIPTION", scope: "READ_WRITE" },
            { name: "ACCOUNT_INFO", scope: "READ_WRITE" },
            { name: "ACCOUNT_DOCUMENT", scope: "READ" },
            ...financialPermissions,
          ],
        },
      );
    } catch (e) {
      if (e.providerRejected) {
        await db
          .prepare(
            "UPDATE payment_activations SET wallet_key_creating=0 WHERE shop_id=?",
          )
          .run(shopId);
        fail(
          422,
          "O Asaas ainda não liberou o gerenciamento de chaves desta subconta. Na conta principal Asaas, habilite temporariamente o gerenciamento de chaves de subcontas e autorize o IP de saída na Whitelist. Depois, tente novamente. A conexão atual permanece preservada.",
        );
      }
      throw e;
    }
    apiKey = created.apiKey || created.access_token;
    if (typeof apiKey !== "string" || apiKey.length < 20)
      fail(
        502,
        "O Asaas não retornou a credencial financeira. Confira a solicitação antes de tentar novamente.",
      );
    // Capture the one-time credential before validating remote resources. Never expose it to the UI.
    await db
      .prepare(
        "UPDATE payment_activations SET wallet_key_secret=?,wallet_key_creating=0 WHERE shop_id=?",
      )
      .run(encryptSecret(apiKey), shopId);
  }
  const conn = { apiKey, environment: row.environment, managed: true };
  const [info, status] = await Promise.all([
    asaasRequest(conn, "/myAccount/commercialInfo/"),
    asaasRequest(conn, "/myAccount/status"),
  ]);
  if (
    hash(
      String(info.cpfCnpj || "")
        .replace(/[.\s/-]/g, "")
        .toUpperCase(),
    ) !== row.document_hash ||
    status.id !== row.provider_id
  )
    fail(409, "A credencial não corresponde à conta desta barbearia.");
  await Promise.all([
    asaasRequest(conn, "/finance/balance"),
    asaasRequest(conn, "/financialTransactions?limit=1"),
    asaasRequest(conn, "/transfers?limit=1"),
  ]);
  const shop = await db
      .prepare("SELECT slug FROM shops WHERE id=?")
      .get(shopId),
    url = callback(shop.slug);
  const hooks = await asaasRequest(conn, "/webhooks?limit=100"),
    hook = hooks.data?.find((item) => item.url === url);
  const settings = {
    name: "Agenbarber · recebimentos",
    url,
    email: info.email,
    enabled: true,
    interrupted: false,
    sendType: "SEQUENTIALLY",
    apiVersion: 3,
    authToken: decryptSecret(row.webhook_secret),
    events: [
      ...new Set([
        ...(hook?.events || []),
        ...transferEvents,
        ...activationEvents,
        "PAYMENT_CREATED",
        "PAYMENT_UPDATED",
        "PAYMENT_CONFIRMED",
        "PAYMENT_RECEIVED",
        "PAYMENT_OVERDUE",
        "PAYMENT_DELETED",
        "PAYMENT_REFUNDED",
        "PAYMENT_CHARGEBACK_REQUESTED",
        "PAYMENT_CHARGEBACK_DISPUTE",
        "PAYMENT_AWAITING_CHARGEBACK_REVERSAL",
        "SUBSCRIPTION_INACTIVATED",
        "SUBSCRIPTION_DELETED",
      ]),
    ],
  };
  await asaasRequest(
    conn,
    hook ? `/webhooks/${hook.id}` : "/webhooks",
    hook ? "PUT" : "POST",
    settings,
  );
  await transaction(async (tx) => {
    await tx
      .prepare(
        "UPDATE shop_payment_connections SET api_secret=?,connected_at=CURRENT_TIMESTAMP WHERE shop_id=? AND environment=?",
      )
      .run(encryptSecret(apiKey), shopId, row.environment);
    await tx
      .prepare(
        "UPDATE payment_activations SET wallet_enabled=1,wallet_key_secret=NULL,wallet_key_creating=0,updated_at=CURRENT_TIMESTAMP WHERE shop_id=?",
      )
      .run(shopId);
    await tx
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(
        user.id,
        `Conexão financeira validada e atualizada: barbearia ${shopId}`,
      );
  }, `wallet:${shopId}`);
  return await platformPaymentSettings(user);
}

export async function recoverPaymentActivation(user, shopId, body) {
  admin(user);
  const row = await rowFor(
    integer(shopId, "a barbearia", 1, Number.MAX_SAFE_INTEGER),
  );
  if (!row || !["uncertain", "creating"].includes(row.state))
    fail(409, "Esta ativação não precisa de recuperação.");
  if (
    row.state === "creating" &&
    Date.now() - Date.parse(row.submitted_at) < 120000
  )
    fail(
      409,
      "A criação ainda pode estar em andamento. Aguarde dois minutos antes de conferir.",
    );
  const profile = JSON.parse(decryptSecret(row.profile_secret)),
    root = await rootConnection();
  if (root.environment !== row.environment)
    fail(409, "Confira o ambiente da ativação.");
  const accounts = await asaasRequest(
    root,
    `/accounts?cpfCnpj=${encodeURIComponent(profile.document)}&limit=2`,
  );
  if (accounts.data?.length !== 1)
    fail(
      409,
      "Não foi possível identificar uma única subconta. Confira diretamente com o Asaas antes de continuar.",
    );
  const remote = accounts.data[0],
    apiKey = text(body.api_key, "a chave recuperada da subconta", 20, 1000);
  if (row.provider_id && row.provider_id !== remote.id)
    fail(
      409,
      "A subconta encontrada difere da solicitação original. Confira com o Asaas.",
    );
  const info = await asaasRequest(
    { environment: row.environment, apiKey },
    "/myAccount/commercialInfo/",
  );
  if (
    hash(
      String(info.cpfCnpj || "")
        .replace(/[.\s/-]/g, "")
        .toUpperCase(),
    ) !== row.document_hash ||
    String(info.email).toLowerCase() !== profile.email.toLowerCase() ||
    !remote.id ||
    !remote.walletId
  )
    fail(409, "A chave informada não corresponde ao titular da ativação.");
  await transaction(async (db) => {
    const current = await rowFor(shopId);
    if (!current || !["uncertain", "creating"].includes(current.state))
      fail(409, "A ativação foi alterada. Atualize a página.");
    await storeConnection(db, current, apiKey);
    await db
      .prepare(
        "UPDATE payment_activations SET state='pending',provider_id=?,wallet_id=?,error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE shop_id=?",
      )
      .run(remote.id, remote.walletId, shopId);
    await db
      .prepare("INSERT INTO audit(user_id,action) VALUES(?,?)")
      .run(
        user.id,
        `Recuperação da ativação de recebimentos: barbearia ${shopId}`,
      );
  }, `shop:${shopId}`);
  await syncActivation(shopId);
  return await platformPaymentSettings(user);
}
