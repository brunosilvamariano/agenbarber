import { fail, HttpError } from "../http/errors.mjs";
const bases = {
  sandbox: "https://api-sandbox.asaas.com/v3",
  production: "https://api.asaas.com/v3",
};
// Provider IDs are opaque. Only bound and protect the URL path segment.
export function validAsaasId(value) {
  return (
    typeof value === "string" &&
    value.length <= 200 &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
}
export async function asaasRequest(connection, path, method = "GET", body) {
  if (!bases[connection.environment] || !/^\/[a-zA-Z0-9?=&_%./-]+$/.test(path))
    throw new Error("Invalid Asaas request");
  let response;
  try {
    response = await fetch(bases[connection.environment] + path, {
      method,
      headers: {
        access_token: connection.apiKey,
        "Content-Type": "application/json",
        "User-Agent": "agenbarber/1.0",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch {
    fail(
      502,
      "O Asaas não respondeu a tempo. Consulte a situação antes de tentar novamente.",
    );
  }
  let data;
  try {
    data = await response.json();
  } catch {
    // An HTML/text error is still an explicit provider rejection when HTTP is 4xx.
    // Preserve that distinction for permission handling and transfer reconciliation.
    if (response.ok)
      fail(
        502,
        "O Asaas retornou uma resposta inválida. Tente consultar novamente em instantes.",
      );
    data = null;
  }
  if (!response.ok) {
    const descriptions = {
      401: connection.managed
        ? "A conexão de recebimentos precisa de conferência. Fale com o suporte Agenbarber."
        : "A chave Asaas não foi aceita. Confira a chave e o ambiente na configuração da barbearia.",
      403: connection.managed
        ? "O Asaas solicitou uma conferência da conta. Consulte suas pendências em Recebimentos ou fale com o suporte Agenbarber."
        : "A conta Asaas não permite esta operação. Confira as permissões da chave.",
      429: "O Asaas está limitando as consultas. Aguarde um momento.",
    };
    // Never forward provider payloads containing credentials, document numbers or payment data.
    const error = new HttpError(
      response.status === 401 || response.status === 403 ? 422 : 502,
      descriptions[response.status] ||
        "O Asaas não concluiu a operação. Confira os dados de cobrança e consulte o painel Asaas.",
    );
    error.providerRejected = response.status < 500;
    error.providerStatus = response.status;
    error.providerCode =
      typeof data?.errors?.[0]?.code === "string"
        ? data.errors[0].code.slice(0, 100)
        : null;
    throw error;
  }
  return data;
}
export function safeInvoiceUrl(value, environment) {
  try {
    const url = new URL(value),
      allowed =
        environment === "sandbox"
          ? ["sandbox.asaas.com", "www.asaas.com", "asaas.com"]
          : ["www.asaas.com", "asaas.com"];
    return url.protocol === "https:" && allowed.includes(url.hostname)
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function chargeState(payment) {
  if (
    ["REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS"].includes(
      payment.status,
    )
  )
    return "refunded";
  if (
    [
      "CHARGEBACK_REQUESTED",
      "CHARGEBACK_DISPUTE",
      "AWAITING_CHARGEBACK_REVERSAL",
    ].includes(payment.status)
  )
    return "disputed";
  if (payment.status === "RECEIVED" || payment.status === "RECEIVED_IN_CASH")
    return "paid";
  // Credit card confirmation secures the receivable; Pix confirmation can be precautionary and waits for RECEIVED.
  if (payment.status === "CONFIRMED" && payment.billingType === "CREDIT_CARD")
    return "paid";
  if (payment.deleted) return "cancelled";
  return "pending";
}
