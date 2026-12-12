"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Crown,
  Plus,
  CalendarDays,
  Scissors,
  Check,
  Pencil,
} from "lucide-react";
import { useBusiness } from "@/features/business/components/business-provider";
import { BusinessState } from "@/features/business/components/business-state";
import { EditorModal } from "@/features/business/components/editor-modal";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { weekDays } from "@/lib/calendar";
import type { CustomerPlan } from "@/types/customer";
import styles from "@/features/customer/styles/customer.module.css";
import blockStyles from "@/features/agenda/styles/block-editor.module.css";
export function PlansPage() {
  const { services, canManage } = useBusiness();
  const [plans, setPlans] = useState<CustomerPlan[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [editor, setEditor] = useState<CustomerPlan | null | false>(false);
  const load = useCallback(async () => {
    setPlans(await api<CustomerPlan[]>("/business/customer-plans"));
  }, []);
  useEffect(() => {
    let alive = true;
    api<CustomerPlan[]>("/business/customer-plans")
      .then((data) => {
        if (alive) setPlans(data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <>
      <BusinessState />
      <div className={styles.hero}>
        <p className={styles.description}>
          Crie combinações de dias, serviços e valores para os seus clientes.
        </p>
        <button
          className={styles.primary}
          disabled={!canManage || !services.some((service) => service.active)}
          onClick={() => setEditor(null)}
        >
          <Plus size={18} />
          Criar plano mensal
        </button>
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Carregando seus planos…</p>
      ) : plans.length ? (
        <div className={styles.grid}>
          {plans.map((plan) => (
            <article className={styles.card} key={plan.id}>
              <div className={styles.cardHead}>
                <span>
                  <Crown size={24} />
                </span>
                <small className={styles.badge}>
                  {plan.active ? "Disponível" : "Pausado"}
                </small>
              </div>
              <h2>{plan.name}</h2>
              <div className={styles.price}>
                {money(plan.price_cents)}
                <small> / mês</small>
              </div>
              {plan.description && <p>{plan.description}</p>}
              <ul className={styles.features}>
                <li>
                  <CalendarDays size={17} />
                  {plan.weekdays.map((day) => weekDays[day]).join(" · ")}
                </li>
                <li>
                  <Scissors size={17} />
                  {services
                    .filter((service) => plan.service_ids.includes(service.id))
                    .map((service) => service.name)
                    .join(" + ")}
                </li>
                <li>
                  <Check size={17} />
                  {plan.max_uses === null
                    ? "Visitas ilimitadas no ciclo"
                    : `${plan.max_uses} visitas por ciclo mensal`}
                </li>
              </ul>
              <button
                className={styles.secondary}
                disabled={!canManage}
                onClick={() => setEditor(plan)}
              >
                <Pencil size={16} />
                Editar condições
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <Crown size={35} />
          <h2>Transforme visitas em rotina.</h2>
          <p>
            Ofereça planos mensais com as condições que fazem sentido para a sua
            barbearia.
          </p>
          {!services.some((service) => service.active) && (
            <p>Cadastre um serviço ativo para criar seu primeiro plano.</p>
          )}
        </div>
      )}
      {editor !== false && (
        <PlanEditor
          plan={editor || undefined}
          onClose={() => setEditor(false)}
          onSaved={load}
        />
      )}
    </>
  );
}
function PlanEditor({
  plan,
  onClose,
  onSaved,
}: {
  plan?: CustomerPlan;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { services } = useBusiness();
  const [days, setDays] = useState(plan?.weekdays || [1, 2, 3, 4]),
    [selected, setSelected] = useState<number[]>(plan?.service_ids || []),
    [unlimited, setUnlimited] = useState(plan?.max_uses == null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      await api(
        `/business/customer-plans${plan ? `/${plan.id}` : ""}`,
        plan ? "PUT" : "POST",
        {
          name: fields.get("name"),
          description: fields.get("description"),
          price_cents: Math.round(
            Number(String(fields.get("price")).replace(",", ".")) * 100,
          ),
          weekdays: days,
          service_ids: selected,
          max_uses: unlimited ? null : Number(fields.get("max_uses")),
          active: fields.get("active") === "on",
        },
      );
      await onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <EditorModal
      title={plan ? "Cada detalhe do seu plano." : "Um novo jeito de cuidar."}
      eyebrow="PLANO MENSAL PARA CLIENTES"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel={plan ? "Salvar plano" : "Criar plano"}
    >
      <label>
        Nome do plano
        <input
          name="name"
          defaultValue={plan?.name}
          required
          maxLength={100}
          placeholder="Ex.: Essencial · Segunda a quinta"
        />
      </label>
      <div className="operations-field-row">
        <label>
          Mensalidade (R$)
          <input
            name="price"
            inputMode="decimal"
            type="number"
            min="5"
            max="100000"
            step="0.01"
            defaultValue={plan ? plan.price_cents / 100 : ""}
            required
            placeholder="140,00"
          />
        </label>
        <label>
          <span>
            Descrição <small className="operations-optional">opcional</small>
          </span>
          <input
            name="description"
            maxLength={500}
            defaultValue={plan?.description}
            placeholder="Uma rotina de cuidado para o seu cliente"
          />
        </label>
      </div>
      <div className={blockStyles.week}>
        <span>Dias em que o cliente pode usar</span>
        <div role="group" aria-label="Dias permitidos no plano">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={days.includes(day)}
              onClick={() =>
                setDays((current) =>
                  current.includes(day)
                    ? current.filter((value) => value !== day)
                    : [...current, day],
                )
              }
            >
              {weekDays[day]}
            </button>
          ))}
        </div>
      </div>
      <div className="operations-field">
        <span>Serviços incluídos</span>
        <div className="service-checkboxes">
          {services
            .filter(
              (service) => service.active || selected.includes(service.id),
            )
            .map((service) => (
              <label key={service.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(service.id)}
                  onChange={() =>
                    setSelected((current) =>
                      current.includes(service.id)
                        ? current.filter((id) => id !== service.id)
                        : [...current, service.id],
                    )
                  }
                />
                <span>
                  {service.name}
                  {!service.active ? " · inativo" : ""}
                </span>
              </label>
            ))}
        </div>
      </div>
      <label className={blockStyles.toggle}>
        <span>
          <strong>Visitas ilimitadas</strong>
          <small>
            Respeitando os dias permitidos e a disponibilidade da agenda.
          </small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={unlimited}
          onChange={(event) => setUnlimited(event.target.checked)}
        />
      </label>
      {!unlimited && (
        <label>
          Quantidade de visitas por ciclo mensal
          <input
            name="max_uses"
            type="number"
            min="1"
            max="100"
            defaultValue={plan?.max_uses || 4}
            required
          />
        </label>
      )}
      <label className="operations-check">
        <input
          name="active"
          type="checkbox"
          defaultChecked={plan ? !!plan.active : true}
        />
        Disponível para novas contratações
      </label>
      <p className="operations-form-note">
        Cada reserva com serviços incluídos utiliza uma visita. Serviços extras
        são cobrados à parte. Alterações valem para novas contratações; as
        condições dos planos já contratados ficam preservadas.
      </p>
    </EditorModal>
  );
}
