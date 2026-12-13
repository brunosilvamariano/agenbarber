"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Crown,
  Scissors,
  MessageCircle,
  Check,
  SkipForward,
  Save,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/api";
import { dashboardPath } from "@/lib/routes";
import { usePlatform } from "@/components/providers/platform-provider";
import { useBusiness } from "@/features/business/components/business-provider";
import { remindersUpdated } from "../hooks/use-reminders";
import ui from "@/features/customer/styles/customer.module.css";
import styles from "@/features/receivings/styles/manual-finance.module.css";
type Followup = {
  fingerprint: string;
  kind: string;
  name: string;
  detail: string;
  message: string;
  whatsapp_url: string | null;
  reminder_status: string;
};
type Data = {
  settings: {
    return_days: number;
    expiry_days: number;
    return_enabled: boolean;
  };
  items: Followup[];
  pending_payments: number;
};
export function CustomerFollowups() {
  const { me } = usePlatform(),
    { canManage } = useBusiness();
  const [data, setData] = useState<Data | null>(null),
    [form, setForm] = useState<Data["settings"] | null>(null),
    [kind, setKind] = useState("return"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    const d = await api<Data>("/business/reminders/customers");
    setData(d);
    setForm((f) => f || d.settings);
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
    const refresh = () => {
      if (document.visibilityState === "visible") void load().catch(() => {});
    };
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [load]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError("");
    try {
      await api("/business/reminders/customers", "PUT", form);
      await load();
      setNotice("Preferências de lembretes atualizadas.");
      window.dispatchEvent(new Event(remindersUpdated));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function handle(item: Followup, status: string) {
    setBusy(true);
    setError("");
    try {
      await api("/business/reminders/customers", "PATCH", {
        fingerprint: item.fingerprint,
        status,
      });
      await load();
      setNotice(
        status === "sent"
          ? "Envio registrado por você."
          : "Lembrete dispensado.",
      );
      window.dispatchEvent(new Event(remindersUpdated));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.panel} aria-label="Retornos e planos">
      <header className={styles.panelHead}>
        <div>
          <h2>Cuidado que continua.</h2>
          <p>
            Lembretes de retorno e renovação para você escolher quando enviar.
          </p>
        </div>
        <Crown size={23} />
      </header>
      {error && (
        <p className={ui.error} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className={ui.success} role="status">
          {notice}
        </p>
      )}
      {data && (
        <div style={{ padding: "0 24px 24px" }}>
          {data.pending_payments > 0 && (
            <p className={ui.notice}>
              <Wallet size={17} /> Há {data.pending_payments} comprovante(s)
              aguardando conferência.{" "}
              <Link
                href={dashboardPath("owner", me?.shop?.slug || "", "finance")}
              >
                Conferir recebimentos
              </Link>
            </p>
          )}
          {form && (
            <details className={styles.settings}>
              <summary>
                <Scissors size={19} />
                <span>
                  Quando lembrar meus clientes?
                  <small>
                    {form.return_enabled
                      ? "Retorno após " + form.return_days + " dias"
                      : "Lembretes de retorno desativados"}{" "}
                    · planos com {form.expiry_days} dias de antecedência
                  </small>
                </span>
              </summary>
              <form className={ui.fields} onSubmit={save}>
                <fieldset
                  disabled={busy || !canManage}
                  className={styles.formGrid}
                >
                  <label>
                    Retorno após a última visita concluída
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={365}
                      required
                      value={form.return_days}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          return_days: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    Antecedência do vencimento do plano (dias)
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={30}
                      required
                      value={form.expiry_days}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          expiry_days: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label className={ui.consent}>
                    <input
                      type="checkbox"
                      checked={form.return_enabled}
                      onChange={(e) =>
                        setForm({ ...form, return_enabled: e.target.checked })
                      }
                    />
                    <span>Mostrar clientes que já podem voltar</span>
                  </label>
                </fieldset>
                <p className={styles.note}>
                  O retorno conta a partir do último atendimento concluído.
                  Clientes com horário futuro reservado saem da lista. As
                  mensagens são enviadas por você pelo WhatsApp.
                </p>
                <button className={ui.primary} disabled={busy || !canManage}>
                  <Save size={16} />
                  Salvar preferências
                </button>
              </form>
            </details>
          )}
          <div className={styles.tabs} style={{ paddingTop: 20 }}>
            {[
              ["return", "Clientes para voltar"],
              ["expiry", "Planos e renovações"],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={kind === id}
                onClick={() => setKind(id)}
              >
                {label} ·{" "}
                {
                  data.items.filter(
                    (i) => i.kind === id && i.reminder_status === "pending",
                  ).length
                }
              </button>
            ))}
          </div>
          <div className={ui.grid}>
            {data.items
              .filter((i) => i.kind === kind && i.reminder_status === "pending")
              .map((item) => (
                <article className={ui.card} key={item.fingerprint}>
                  <h3>{item.name}</h3>
                  <p>{item.detail}</p>
                  <details>
                    <summary>Conferir mensagem</summary>
                    <p style={{ whiteSpace: "pre-wrap" }}>{item.message}</p>
                  </details>
                  <div className={ui.actions}>
                    {item.whatsapp_url && (
                      <a
                        className={ui.primary}
                        href={item.whatsapp_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle size={16} />
                        Abrir WhatsApp
                      </a>
                    )}
                    <button
                      className={ui.secondary}
                      disabled={busy || !canManage}
                      onClick={() => void handle(item, "sent")}
                    >
                      <Check size={15} />
                      Já enviei
                    </button>
                    <button
                      className={ui.secondary}
                      disabled={busy || !canManage}
                      onClick={() => void handle(item, "skipped")}
                    >
                      <SkipForward size={15} />
                      Dispensar
                    </button>
                  </div>
                </article>
              ))}
          </div>
          {!data.items.some(
            (i) => i.kind === kind && i.reminder_status === "pending",
          ) && (
            <div className={styles.empty}>
              <Check size={26} />
              <h3>Nenhum lembrete pendente.</h3>
              <p>
                {kind === "return" && !form?.return_enabled
                  ? "Ative e defina os dias nas preferências acima."
                  : "Os próximos cuidados aparecerão aqui."}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
