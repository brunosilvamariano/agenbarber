"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  KeyRound,
  Landmark,
  RefreshCw,
  ShieldCheck,
  Wallet,
  ExternalLink,
} from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { pixKeyLabels } from "@/lib/payment-labels";
import { localDate, dateLabel } from "@/lib/calendar";
import { DateField } from "@/components/ui/date-field";
import type { ShopWallet, WalletStatement } from "@/types/wallet";
import { PixDestinationDialog } from "./pix-destination-dialog";
import { TransferDialog } from "./transfer-dialog";
import styles from "../styles/receivings.module.css";

const labels: Record<string, string> = {
  sending: "Enviando",
  uncertain: "Em conferência",
  pending: "Aguardando Asaas",
  processing: "Em processamento",
  scheduled: "Agendada",
  blocked: "Em análise",
  done: "Concluída",
  failed: "Não concluída",
  cancelled: "Cancelada",
};
const shortDate = (value: string) =>
  dateLabel(value.slice(0, 10), {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
export function WalletPanel({ revision }: { revision: number }) {
  const [wallet, setWallet] = useState<ShopWallet | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [dialog, setDialog] = useState<"pix" | "transfer" | null>(null),
    [tab, setTab] = useState("statement");
  const [start, setStart] = useState(() => localDate().slice(0, 7) + "-01"),
    [finish, setFinish] = useState(localDate),
    [statement, setStatement] = useState<WalletStatement | null>(null),
    [statementError, setStatementError] = useState(""),
    [statementBusy, setStatementBusy] = useState(false);
  const generation = useRef(0),
    statementGeneration = useRef(0);
  const load = useCallback(async () => {
    const ticket = ++generation.current;
    const next = await api<ShopWallet>("/business/finance/wallet");
    if (ticket === generation.current) {
      setWallet(next);
      setError("");
    }
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
    return () => {
      generation.current++;
    };
  }, [load, revision]);
  const loadStatement = useCallback(
    async (from: string, to: string, offset = 0) => {
      const ticket = ++statementGeneration.current;
      setStatementBusy(true);
      setStatementError("");
      try {
        const next = await api<WalletStatement>(
          `/business/finance/statement?start=${from}&finish=${to}&offset=${offset}`,
        );
        if (ticket === statementGeneration.current) setStatement(next);
      } catch (e) {
        if (ticket === statementGeneration.current)
          setStatementError((e as Error).message);
      } finally {
        if (ticket === statementGeneration.current) setStatementBusy(false);
      }
    },
    [],
  );
  const access = wallet?.access;
  useEffect(() => {
    if (access === "ready")
      void loadStatement(localDate().slice(0, 7) + "-01", localDate());
    return () => {
      statementGeneration.current++;
    };
  }, [access, loadStatement]);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      await load();
      if (access === "ready" && tab === "statement")
        await loadStatement(
          statement?.start || start,
          statement?.finish || finish,
          statement?.offset || 0,
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function refreshTransfer(id: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/business/finance/transfers/${id}`);
      await load();
      setNotice("Situação consultada no Asaas.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function filter(event: FormEvent) {
    event.preventDefault();
    void loadStatement(start, finish);
  }
  if (!wallet)
    return (
      <div className={styles.loading} role={error ? "alert" : "status"}>
        <Wallet size={22} />
        {error || "Consultando sua conta de recebimentos…"}
      </div>
    );
  if (!wallet.connected) return null;
  const ready = wallet.access === "ready" && wallet.approved,
    canTransfer =
      ready &&
      !!wallet.destination &&
      (wallet.balance_cents || 0) > 0 &&
      !wallet.unresolved;
  return (
    <section className={styles.wallet} aria-labelledby="wallet-title">
      <div className={styles.toolbar}>
        <div>
          <span className={styles.kicker}>SUA CONTA DE RECEBIMENTOS</span>
          <h2 id="wallet-title">Seu trabalho. Seu dinheiro.</h2>
        </div>
        <button
          className={styles.secondary}
          disabled={busy}
          onClick={() => void refresh()}
        >
          <RefreshCw size={16} className={busy ? styles.spin : ""} />
          Atualizar saldo
        </button>
      </div>
      {wallet.environment === "sandbox" && (
        <p className={styles.warning}>
          Você está no Sandbox do Asaas. Saldos, extrato e transferências são de
          teste, sem movimentação de dinheiro real.
        </p>
      )}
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
      {wallet.access !== "ready" && (
        <p className={styles.info} role="status">
          <ShieldCheck size={20} />
          {wallet.access === "permissions_required"
            ? "Sua conta está vinculada. A equipe Agenbarber precisa atualizar a conexão financeira para liberar saldo, extrato e transferências. As cobranças existentes estão preservadas."
            : "Não foi possível consultar o Asaas agora. Seu saldo não foi alterado. Tente atualizar em instantes."}
        </p>
      )}
      <div className={styles.overview}>
        <article className={styles.balance}>
          <div className={styles.balanceTop}>
            <span>
              <Wallet size={20} />
              Saldo disponível
            </span>
            <span className={styles.provider}>ASAAS</span>
          </div>
          <strong className={styles.balanceValue}>
            {wallet.balance_cents === null ? "—" : money(wallet.balance_cents)}
          </strong>
          <p>Valor liberado pelo Asaas para movimentação.</p>
          <button
            className={styles.balanceButton}
            disabled={!canTransfer || busy}
            onClick={() => setDialog("transfer")}
          >
            <ArrowUpRight size={19} />
            Transferir para meu banco
          </button>
          <small>
            {wallet.unresolved
              ? "Uma transferência precisa de conferência antes de continuar."
              : !wallet.destination
                ? "Cadastre sua chave Pix para preparar uma transferência."
                : wallet.balance_cents === 0
                  ? "Seus recebimentos aparecerão aqui quando forem liberados."
                  : "Confira o destino e o valor antes de confirmar."}
          </small>
        </article>
        <article className={styles.destination}>
          <div className={styles.cardLabel}>
            <span className={styles.icon}>
              <Landmark size={21} />
            </span>
            <span>MEU BANCO</span>
            {wallet.destination && (
              <Check size={18} className={styles.verified} />
            )}
          </div>
          {wallet.destination ? (
            <>
              <h3>{wallet.destination.bank_name}</h3>
              <p>{wallet.destination.holder_name}</p>
              <div className={styles.key}>
                <KeyRound size={17} />
                <span>
                  {pixKeyLabels[wallet.destination.key_type] ||
                    wallet.destination.key_type}{" "}
                  · {wallet.destination.key_masked}
                </span>
              </div>
              <p className={styles.help}>
                <ShieldCheck size={14} />
                Titular conferido pelo Asaas
              </p>
            </>
          ) : (
            <>
              <h3>O destino dos seus recebimentos.</h3>
              <p>
                Use uma chave Pix de uma conta do mesmo titular da sua conta de
                recebimentos.
              </p>
            </>
          )}
          <button
            className={styles.secondary}
            disabled={!ready || busy}
            onClick={() => setDialog("pix")}
          >
            <KeyRound size={16} />
            {wallet.destination
              ? "Alterar chave Pix"
              : "Cadastrar minha chave Pix"}
          </button>
        </article>
      </div>
      <div className={styles.activity}>
        <div className={styles.activityHead}>
          <nav className={styles.tabs} aria-label="Movimentações financeiras">
            <button
              aria-pressed={tab === "statement"}
              onClick={() => setTab("statement")}
            >
              <FileText size={17} />
              Extrato
            </button>
            <button
              aria-pressed={tab === "transfers"}
              onClick={() => setTab("transfers")}
            >
              <ArrowUpRight size={17} />
              Transferências
            </button>
          </nav>
          <span className={styles.activityNote}>
            <ShieldCheck size={15} />
            Informações do Asaas
          </span>
        </div>
        {tab === "statement" ? (
          <>
            <form className={styles.filters} onSubmit={filter}>
              <label>
                De
                <DateField
                  label="Data inicial do extrato"
                  value={start}
                  onChange={setStart}
                  max={finish}
                  disabled={statementBusy || access !== "ready"}
                />
              </label>
              <label>
                Até
                <DateField
                  label="Data final do extrato"
                  value={finish}
                  onChange={setFinish}
                  min={start}
                  disabled={statementBusy || access !== "ready"}
                />
              </label>
              <button
                className={styles.secondary}
                disabled={statementBusy || access !== "ready"}
              >
                Consultar extrato
              </button>
            </form>
            {statementError && (
              <p className={styles.error} role="alert">
                {statementError}
              </p>
            )}
            {statementBusy ? (
              <p className={styles.loading} role="status">
                Consultando movimentações…
              </p>
            ) : statement?.items.length ? (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <caption className={styles.srOnly}>
                      Extrato da conta de recebimentos
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Movimentação</th>
                        <th scope="col">Data</th>
                        <th scope="col">Valor</th>
                        <th scope="col">Saldo após</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statement.items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <span className={styles.movement}>
                              <span
                                className={styles.movementIcon}
                                data-credit={item.value_cents > 0}
                              >
                                {item.value_cents > 0 ? (
                                  <ArrowDownLeft size={18} />
                                ) : (
                                  <ArrowUpRight size={18} />
                                )}
                              </span>
                              <span>{item.description}</span>
                            </span>
                          </td>
                          <td>{shortDate(item.date)}</td>
                          <td
                            className={styles.amount}
                            data-credit={item.value_cents > 0}
                          >
                            {item.value_cents > 0 ? "+ " : "− "}
                            {money(Math.abs(item.value_cents))}
                          </td>
                          <td>{money(item.balance_cents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={styles.pagination}>
                  <span>Página {Math.floor(statement.offset / 20) + 1}</span>
                  <button
                    aria-label="Página anterior do extrato"
                    className={styles.secondary}
                    disabled={!statement.offset || statementBusy}
                    onClick={() =>
                      void loadStatement(
                        statement.start,
                        statement.finish,
                        Math.max(0, statement.offset - 20),
                      )
                    }
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    aria-label="Próxima página do extrato"
                    className={styles.secondary}
                    disabled={!statement.has_more || statementBusy}
                    onClick={() =>
                      void loadStatement(
                        statement.start,
                        statement.finish,
                        statement.offset + 20,
                      )
                    }
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </>
            ) : (
              <div className={styles.empty}>
                <FileText size={29} />
                <h3>
                  {access === "ready"
                    ? "Seu extrato começa aqui."
                    : "Seu extrato, em breve."}
                </h3>
                <p>
                  {access === "ready"
                    ? "As entradas, tarifas e transferências aparecerão conforme forem registradas pelo Asaas. Não há movimentações no período consultado."
                    : "As movimentações estarão disponíveis após a preparação da conexão financeira."}
                </p>
              </div>
            )}
          </>
        ) : wallet.transfers.length ? (
          <ul className={styles.transfers}>
            {wallet.transfers.map((item) => (
              <li key={item.id}>
                <span className={styles.movementIcon}>
                  <ArrowUpRight size={20} />
                </span>
                <div className={styles.transferInfo}>
                  <strong>{item.bank_name}</strong>
                  <span>
                    {item.holder_name} · {shortDate(item.created_at)}
                  </span>
                  <small>
                    {pixKeyLabels[item.key_type] || item.key_type} ·{" "}
                    {item.key_masked}
                  </small>
                  {item.awaiting_authorization && (
                    <small>
                      O Asaas solicitou uma autorização adicional. Fale com o
                      suporte Agenbarber.
                    </small>
                  )}
                </div>
                <div className={styles.transferAmount}>
                  <strong>{money(item.amount_cents)}</strong>
                  <span className={styles.badge} data-state={item.state}>
                    {labels[item.state] || "Em conferência"}
                  </span>
                  {item.fee_cents !== null && (
                    <small>
                      Tarifa: {money(item.fee_cents)}
                      {item.net_cents !== null
                        ? ` · Líquido: ${money(item.net_cents)}`
                        : ""}
                    </small>
                  )}
                </div>
                <div className={styles.transferActions}>
                  <button
                    className={styles.textButton}
                    disabled={busy}
                    onClick={() => void refreshTransfer(item.id)}
                  >
                    <RefreshCw size={15} />
                    Consultar
                  </button>
                  {item.receipt_url && (
                    <a
                      className={styles.textButton}
                      href={item.receipt_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={15} />
                      Comprovante
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.empty}>
            <Building2 size={30} />
            <h3>Seu dinheiro, acompanhado.</h3>
            <p>
              Suas solicitações de transferência, tarifas e comprovantes ficarão
              disponíveis aqui.
            </p>
          </div>
        )}
      </div>
      <p className={styles.legal}>
        Conta de pagamento e serviços financeiros prestados pelo{" "}
        <a href="https://www.asaas.com/" target="_blank" rel="noreferrer">
          Asaas
        </a>
        . Disponibilidade, tarifas e autorizações seguem as condições da sua
        conta.
      </p>
      {dialog === "pix" && (
        <PixDestinationDialog
          sandbox={wallet.environment === "sandbox"}
          onClose={() => setDialog(null)}
          onDone={async () => {
            await load();
            setNotice(
              "Chave Pix conferida e salva. Nenhuma transferência foi realizada.",
            );
          }}
        />
      )}
      {dialog === "transfer" && (
        <TransferDialog
          wallet={wallet}
          onClose={() => setDialog(null)}
          onDone={async (message) => {
            setNotice(message);
            setTab("transfers");
            try {
              await load();
            } catch {
              setError(
                "A solicitação foi registrada. Atualize para consultar seu histórico.",
              );
            }
          }}
        />
      )}
    </section>
  );
}
