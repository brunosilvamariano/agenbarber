"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Check,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api";
import type { PlatformPayments } from "@/types/payment-activation";
import styles from "../styles/activation.module.css";
import { PlatformSetupGuide } from "./platform-setup-guide";
import { TransferSecuritySettings } from "./transfer-security-settings";
export function PlatformPaymentsSettings() {
  const [data, setData] = useState<PlatformPayments | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [environment, setEnvironment] = useState("sandbox"),
    [key, setKey] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [enabled, setEnabled] = useState(false);
  const [recovery, setRecovery] = useState<number | null>(null),
    [recoveryKey, setRecoveryKey] = useState("");
  const [walletShop, setWalletShop] = useState<number | null>(null),
    [walletKey, setWalletKey] = useState(""),
    [walletConfirmed, setWalletConfirmed] = useState(false);
  const load = useCallback(async () => {
    const next = await api<PlatformPayments>("/admin/payment-platform");
    setData(next);
    setEnvironment(next.environment);
    setConfirmed(next.baas_confirmed);
    setEnabled(next.enabled);
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [load]);
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setData(
        await api<PlatformPayments>("/admin/payment-platform", "PUT", {
          environment,
          api_key: key,
          baas_confirmed: confirmed,
          enabled,
        }),
      );
      setKey("");
      setNotice(
        environment === "sandbox"
          ? "Conta Sandbox validada e chave salva. Esta configuração é exclusiva de testes."
          : "Conta empresarial validada. A habilitação do BaaS permanece sujeita ao alinhamento com o Asaas.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function recover(event: FormEvent) {
    event.preventDefault();
    if (!recovery) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setData(
        await api<PlatformPayments>(
          `/admin/payment-platform/${recovery}`,
          "POST",
          { api_key: recoveryKey },
        ),
      );
      setRecovery(null);
      setRecoveryKey("");
      setNotice("Conta vinculada após conferência do titular no Asaas.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function prepareWallet(event: FormEvent) {
    event.preventDefault();
    if (!walletShop) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setData(
        await api<PlatformPayments>(
          `/admin/payment-platform/${walletShop}/wallet`,
          "POST",
          { confirm: walletConfirmed, api_key: walletKey },
        ),
      );
      setWalletKey("");
      setWalletShop(null);
      setWalletConfirmed(false);
      setNotice(
        "Conexão financeira validada. Saldo, extrato e transferências estão disponíveis no painel da barbearia.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={`${styles.card} ${styles.adminCard}`}
      aria-labelledby="platform-payments-title"
    >
      <div className={styles.cardTop}>
        <span className={styles.icon}>
          <Wallet size={25} />
        </span>
        <span className={styles.badge} data-ready={!!data?.enabled}>
          {data?.configured
            ? data.enabled
              ? "Cadastro guiado liberado"
              : "Novas ativações pausadas"
            : "Configuração pendente"}
        </span>
      </div>
      <span className={styles.eyebrow}>AGENBARBER · CONFIGURAÇÃO CENTRAL</span>
      <h2 id="platform-payments-title">
        Ativação de recebimentos das barbearias
      </h2>
      <p className={styles.description}>
        Configure uma vez a conta empresarial do Agenbarber. Cada barbearia
        poderá preencher seu cadastro e acompanhar a verificação em
        Recebimentos.
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className={styles.success} role="status">
          {notice}
        </p>
      )}
      {!data ? (
        <p role="status">Consultando configuração…</p>
      ) : (
        <>
          {data.account_name && (
            <p className={styles.help}>
              Conta validada: <strong>{data.account_name}</strong>. Ambiente:{" "}
              {data.environment === "sandbox" ? "testes" : "produção"}.
            </p>
          )}
          <PlatformSetupGuide data={data} />
          <form onSubmit={save} className={styles.adminForm}>
            <fieldset className={styles.fields} disabled={busy}>
              <label>
                Ambiente do Agenbarber
                <SelectField
                  label="Ambiente da conta empresarial"
                  value={environment}
                  onChange={setEnvironment}
                  options={[
                    { value: "sandbox", label: "Testes · Sandbox" },
                    { value: "production", label: "Produção · Contas reais" },
                  ]}
                />
              </label>
              <label>
                Chave da conta empresarial Asaas
                <input
                  type="password"
                  autoComplete="off"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  minLength={20}
                  maxLength={1000}
                  required={
                    !data.configured || environment !== data.environment
                  }
                  placeholder={
                    data.configured
                      ? "Deixe vazio para manter a chave salva"
                      : "Informe a chave da conta empresarial do Agenbarber"
                  }
                />
              </label>
              <label className={styles.consent}>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  required
                />
                <span>
                  {environment === "sandbox"
                    ? "Habilitei o White Label para subcontas e selecionei Cliente Baas nas configurações desta conta Sandbox. Esta confirmação vale apenas para testes."
                    : "Confirmei com o Asaas que o BaaS está habilitado para esta conta e ambiente, incluindo as condições comerciais, a identidade visual exigida e a operação de subcontas."}
                </span>
              </label>
              <label className={styles.consent}>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                <span>
                  Permitir novas solicitações de ativação pelas barbearias.
                </span>
              </label>
              {environment === "sandbox" && !data.callback_ready && (
                <p className={styles.help}>
                  Você já pode validar e salvar a chave de testes. Mantenha as
                  novas solicitações pausadas até preparar um endereço público
                  com HTTPS para receber as notificações do Asaas.
                </p>
              )}
              <p className={styles.help}>
                Permissões da conta principal: informações da conta (leitura) e
                subcontas (leitura e escrita). A validação da chave não comprova
                habilitação contratual do BaaS. Credenciais são protegidas no
                servidor.
              </p>
              <div className={styles.buttons}>
                <button className={styles.primary} disabled={busy}>
                  {busy ? "Validando…" : "Validar e salvar"}
                  <Check size={17} />
                </button>
                <a
                  className={styles.secondary}
                  href="https://docs.asaas.com/docs/sobre-baas"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Requisitos do Asaas
                  <ExternalLink size={15} />
                </a>
              </div>
            </fieldset>
          </form>
          <div className={styles.adminQueue}>
            <div className={styles.queueHeading}>
              <h3>Acompanhamento das ativações</h3>
              <button
                aria-label="Atualizar ativações"
                className={styles.secondary}
                disabled={busy}
                onClick={() => void load().catch((e) => setError(e.message))}
              >
                <RefreshCw size={17} />
              </button>
            </div>
            {!data.activations.length ? (
              <p className={styles.help}>
                As solicitações das barbearias aparecerão aqui.
              </p>
            ) : (
              <ul>
                {data.activations.map((item) => (
                  <li key={item.shop_id}>
                    <ShieldCheck size={18} />
                    <div>
                      <strong>{item.shop_name}</strong>
                      <small>
                        {(
                          {
                            draft:
                              "Rascunho salvo · ainda não enviado ao Asaas",
                            creating: "Solicitação em andamento",
                            uncertain: "Precisa de conferência",
                            pending: "Em verificação",
                            approved: "Aprovado",
                            rejected: "Ajuste necessário",
                            needs_update: "Atualização cadastral pendente",
                          } as Record<string, string>
                        )[item.state] || item.state}
                        {item.environment === "sandbox" ? " · Testes" : ""}
                      </small>
                    </div>
                    {["uncertain", "creating"].includes(item.state) && (
                      <button
                        className={styles.secondary}
                        disabled={busy}
                        onClick={() => {
                          setRecovery(item.shop_id);
                          setRecoveryKey("");
                        }}
                      >
                        Conferir conta
                      </button>
                    )}
                    {["approved", "pending", "needs_update"].includes(
                      item.state,
                    ) && (
                      <button
                        className={styles.secondary}
                        disabled={busy}
                        onClick={() => {
                          setWalletShop(item.shop_id);
                          setWalletKey("");
                          setWalletConfirmed(false);
                        }}
                      >
                        {item.wallet_enabled
                          ? "Revalidar financeiro"
                          : "Preparar saldo e transferências"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <TransferSecuritySettings />
          {walletShop && (
            <form className={styles.recovery} onSubmit={prepareWallet}>
              <h3>Preparar o financeiro da barbearia</h3>
              <p className={styles.help}>
                A atualização mantém a mesma conta e as cobranças existentes. O
                Agenbarber solicita uma credencial com acesso a saldo, extrato,
                consulta de chave Pix e transferências. As chaves ficam
                protegidas no servidor.
              </p>
              <p className={styles.help}>
                O Asaas exige que o gerenciamento de chaves de subcontas esteja
                temporariamente habilitado e que o IP de saída esteja autorizado
                na Whitelist da conta principal. Se essa preparação ainda
                estiver pendente, a conexão atual será mantida.
              </p>
              <details>
                <summary>
                  Já tenho uma credencial financeira da subconta
                </summary>
                <label>
                  Chave da própria subconta
                  <input
                    type="password"
                    autoComplete="off"
                    value={walletKey}
                    onChange={(e) => setWalletKey(e.target.value)}
                    minLength={20}
                    maxLength={1000}
                    placeholder="Opcional · nunca informe a chave da conta principal aqui"
                  />
                </label>
                <p className={styles.help}>
                  Permissões: FINANCIAL_TRANSACTION (leitura), PIX_ADDRESS_KEY
                  (leitura), TRANSFER e WEBHOOK (leitura e escrita), além das
                  permissões de cobranças, clientes, assinaturas e cadastro já
                  utilizadas.
                </p>
              </details>
              <label className={styles.consent}>
                <input
                  type="checkbox"
                  required
                  checked={walletConfirmed}
                  onChange={(e) => setWalletConfirmed(e.target.checked)}
                />
                <span>
                  Autorizo preparar os recursos financeiros desta barbearia na
                  mesma conta Asaas vinculada.
                </span>
              </label>
              <div className={styles.buttons}>
                <button
                  type="button"
                  className={styles.secondary}
                  disabled={busy}
                  onClick={() => setWalletShop(null)}
                >
                  Cancelar
                </button>
                <button
                  className={styles.primary}
                  disabled={busy || !walletConfirmed}
                >
                  {busy
                    ? "Conferindo conexão…"
                    : "Validar e preparar financeiro"}
                </button>
              </div>
            </form>
          )}
          {recovery && (
            <form className={styles.recovery} onSubmit={recover}>
              <h3>Vincular a conta após conferência</h3>
              <p className={styles.help}>
                Confira no Asaas a solicitação desta barbearia e recupere ou
                gere uma credencial da subconta. O sistema confere o titular
                antes de vincular, sem criar outra conta.
              </p>
              <label>
                Chave da subconta
                <input
                  type="password"
                  autoComplete="off"
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  required
                  minLength={20}
                  maxLength={1000}
                />
              </label>
              <div className={styles.buttons}>
                <button
                  className={styles.secondary}
                  type="button"
                  disabled={busy}
                  onClick={() => setRecovery(null)}
                >
                  Cancelar
                </button>
                <button className={styles.primary} disabled={busy}>
                  Conferir e vincular
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
