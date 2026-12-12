"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { SelectField } from "@/components/ui/select-field";
import { PhoneField } from "@/components/ui/phone-field";
import { BirthdateField } from "@/components/ui/birthdate-field";
import { DocumentField } from "@/components/ui/document-field";
import { CurrencyField } from "@/components/ui/currency-field";
import { formatPhoneInput } from "@/lib/contact.mjs";
import {
  formatDocumentInput,
  formatReais,
  formatPostalCodeInput,
} from "@/lib/brazilian-formats.mjs";
import { usePlatform } from "@/components/providers/platform-provider";
import { api } from "@/lib/api";
import type {
  ActivationProfile,
  PaymentActivation,
} from "@/types/payment-activation";
import styles from "../styles/activation.module.css";
import { ActivationSubmissionGuide } from "./activation-submission-guide";

export function ActivationWizard({
  data,
  onClose,
  onSaved,
}: {
  data: PaymentActivation;
  onClose: () => void;
  onSaved: (data: PaymentActivation) => void;
}) {
  const { me } = usePlatform();
  const updating = ["needs_update", "rejected", "pending"].includes(data.state);
  const [profile, setProfile] = useState<ActivationProfile>({
    person_type: "individual",
    name: me?.user.name || "",
    email: me?.user.email || "",
    document: "",
    birthday: "",
    company_type: "MEI",
    phone: me?.shop?.phone || "",
    income: "",
    postal_code: "",
    address: "",
    address_number: "",
    complement: "",
    province: "",
    ...data.profile,
  });
  const [step, setStep] = useState(updating ? 0 : data.step),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [consent, setConsent] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.closest("dialog")?.scrollTo({ top: 0, behavior: "auto" });
  }, [step]);
  function field(name: keyof ActivationProfile, value: string) {
    setProfile((prev) => ({ ...prev, [name]: value }));
    setError("");
  }
  async function save(next: number, close = false) {
    setBusy(true);
    setError("");
    try {
      if (!updating)
        onSaved(
          await api<PaymentActivation>("/business/finance/activation", "PUT", {
            profile,
            step: next,
          }),
        );
      setStep(next);
      if (close) onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step < 2) {
      await save(step + 1);
      return;
    }
    if (!data.available && !updating) {
      await save(step, true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (!updating)
        await api("/business/finance/activation", "PUT", { profile, step });
      const next = await api<PaymentActivation>(
        updating
          ? "/business/finance/activation/profile"
          : "/business/finance/activation",
        updating ? "PUT" : "POST",
        { profile, consent, consent_version: data.consent_version },
      );
      onSaved(next);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      if (!updating) {
        try {
          const current = await api<PaymentActivation>(
            "/business/finance/activation",
          );
          onSaved(current);
          if (!["draft", "not_started"].includes(current.state)) onClose();
        } catch {
          /* Keep the original message when status cannot be refreshed. */
        }
      }
    } finally {
      setBusy(false);
    }
  }
  const label = (
    name: keyof ActivationProfile,
    title: string,
    options: {
      type?: string;
      placeholder?: string;
      max?: number;
      required?: boolean;
      inputMode?: "numeric" | "decimal";
    } = {},
  ) => (
    <label>
      {title}
      <input
        name={name}
        type={options.type || "text"}
        value={
          name === "postal_code"
            ? formatPostalCodeInput(profile[name])
            : profile[name]
        }
        onChange={(e) =>
          field(
            name,
            name === "postal_code"
              ? formatPostalCodeInput(e.target.value)
              : e.target.value,
          )
        }
        required={options.required !== false}
        maxLength={options.max || 120}
        placeholder={options.placeholder}
        inputMode={options.inputMode}
        readOnly={updating && ["name", "document"].includes(name)}
      />
    </label>
  );
  return (
    <Modal
      labelledBy="activation-wizard-title"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className={styles.wizard}>
        <button
          className="modal-close"
          aria-label="Fechar ativação"
          onClick={onClose}
          disabled={busy}
        >
          <X size={20} />
        </button>
        <span className={styles.icon}>
          <ShieldCheck size={25} />
        </span>
        <span className={styles.eyebrow}>RECEBIMENTOS · ASAAS</span>
        <h2 id="activation-wizard-title">
          {updating
            ? "Confira seu cadastro."
            : "Seu próximo passo para receber."}
        </h2>
        <p className={styles.description}>
          Cadastro de recebimentos da <strong>{me?.shop?.name}</strong>. Informe
          os dados do titular da conta e salve para continuar quando precisar.
        </p>
        <ol className={styles.steps} aria-label="Etapas da ativação">
          {["Titular", "Endereço", "Conferência"].map((name, index) => (
            <li
              key={name}
              data-current={step === index}
              data-done={step > index}
              aria-current={step === index ? "step" : undefined}
            >
              <span>{step > index ? <Check size={14} /> : index + 1}</span>
              {name}
            </li>
          ))}
        </ol>
        <form ref={form} onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy} className={styles.fields}>
            {step === 0 && (
              <>
                <div className={styles.switch} aria-label="Tipo de titular">
                  <button
                    type="button"
                    aria-pressed={profile.person_type === "individual"}
                    disabled={updating}
                    onClick={() => field("person_type", "individual")}
                  >
                    Pessoa física
                  </button>
                  <button
                    type="button"
                    aria-pressed={profile.person_type === "company"}
                    disabled={updating}
                    onClick={() => field("person_type", "company")}
                  >
                    Empresa
                  </button>
                </div>
                {label(
                  "name",
                  profile.person_type === "company"
                    ? "Razão social"
                    : "Nome completo",
                  { max: 120 },
                )}
                <label>
                  {profile.person_type === "company" ? "CNPJ" : "CPF"}
                  <DocumentField
                    name="document"
                    kind={profile.person_type === "company" ? "cnpj" : "cpf"}
                    value={profile.document}
                    onChange={(value) => field("document", value)}
                    required
                    readOnly={updating}
                  />
                </label>
                {profile.person_type === "company" ? (
                  <label>
                    Tipo de empresa
                    <SelectField
                      label="Tipo de empresa"
                      value={profile.company_type}
                      onChange={(value) => field("company_type", value)}
                      disabled={busy || updating}
                      options={[
                        {
                          value: "MEI",
                          label: "Microempreendedor individual (MEI)",
                        },
                        { value: "INDIVIDUAL", label: "Empresário individual" },
                        {
                          value: "LIMITED",
                          label: "Sociedade limitada (LTDA)",
                        },
                      ]}
                    />
                  </label>
                ) : (
                  <label>
                    Data de nascimento
                    <BirthdateField
                      label="Data de nascimento do titular"
                      name="birthday"
                      value={profile.birthday}
                      onChange={(value) => field("birthday", value)}
                      required
                      disabled={updating}
                    />
                  </label>
                )}
                {label("email", "E-mail de contato", {
                  type: "email",
                  max: 254,
                })}
                <label>
                  Celular com DDD
                  <PhoneField
                    name="phone"
                    value={profile.phone}
                    onChange={(value) => field("phone", value)}
                    required
                  />
                </label>
                <label>
                  {profile.person_type === "company"
                    ? "Faturamento mensal aproximado (R$)"
                    : "Renda mensal aproximada (R$)"}
                  <CurrencyField
                    name="income"
                    value={profile.income}
                    onChange={(value) => field("income", value)}
                    required
                  />
                </label>
                <p className={styles.help}>
                  A renda ou o faturamento mensal do titular é usado na análise
                  cadastral.
                </p>
              </>
            )}
            {step === 1 && (
              <>
                <div className={styles.row}>
                  {label("postal_code", "CEP", {
                    inputMode: "numeric",
                    placeholder: "00000-000",
                    max: 12,
                  })}
                  {label("address_number", "Número", {
                    placeholder: "Ex.: 120 ou S/N",
                    max: 20,
                  })}
                </div>
                {label("address", "Rua ou avenida", { max: 150 })}
                {label("province", "Bairro", { max: 100 })}
                {label("complement", "Complemento (opcional)", {
                  required: false,
                  max: 100,
                })}
                <p className={styles.help}>
                  O Asaas identifica a cidade e o estado pelo CEP informado.
                </p>
              </>
            )}
            {step === 2 && (
              <>
                <div className={styles.review}>
                  <h3>Pronto para conferir?</h3>
                  <dl>
                    <div>
                      <dt>Barbearia</dt>
                      <dd>{me?.shop?.name}</dd>
                    </div>
                    <div>
                      <dt>Titular</dt>
                      <dd>{profile.name}</dd>
                    </div>
                    <div>
                      <dt>
                        {profile.person_type === "company" ? "CNPJ" : "CPF"}
                      </dt>
                      <dd>
                        {formatDocumentInput(
                          profile.document,
                          profile.person_type === "company" ? "cnpj" : "cpf",
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>E-mail</dt>
                      <dd>{profile.email}</dd>
                    </div>
                    <div>
                      <dt>WhatsApp</dt>
                      <dd>{formatPhoneInput(profile.phone)}</dd>
                    </div>
                    <div>
                      <dt>Endereço</dt>
                      <dd>
                        {profile.address}, {profile.address_number}
                        <br />
                        {profile.province} ·{" "}
                        {formatPostalCodeInput(profile.postal_code)}
                      </dd>
                    </div>
                    <div>
                      <dt>Renda / faturamento</dt>
                      <dd>{formatReais(profile.income)}</dd>
                    </div>
                  </dl>
                </div>
                <p className={styles.help}>
                  Ao enviar, o Agenbarber solicitará a criação da conta de
                  recebimentos desta barbearia no Asaas. A identificação e a
                  análise cadastral são realizadas pelo Asaas. Taxas seguem as
                  condições da conta e da operação.
                </p>
                {data.environment === "sandbox" &&
                  (data.available || updating) && (
                    <p className={styles.notice}>
                      Ambiente de testes. Esta etapa não habilita recebimentos
                      de dinheiro real.
                    </p>
                  )}
                {data.available || updating ? (
                  <label className={styles.consent}>
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      required
                    />
                    <span>
                      Confirmo que os dados são meus ou da empresa que
                      represento e autorizo o envio ao Asaas para{" "}
                      {updating
                        ? "atualizar a conta"
                        : "criar a conta de recebimentos"}{" "}
                      e realizar a verificação de identidade.
                    </span>
                  </label>
                ) : (
                  <ActivationSubmissionGuide />
                )}
              </>
            )}
          </fieldset>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.formActions}>
            {step > 0 && (
              <button
                type="button"
                className={styles.secondary}
                disabled={busy}
                onClick={() => setStep(step - 1)}
              >
                <ArrowLeft size={16} />
                Voltar
              </button>
            )}
            {!updating && (
              <button
                type="button"
                className={styles.save}
                disabled={busy}
                onClick={() => void save(step, true)}
              >
                <Save size={15} />
                Salvar e sair
              </button>
            )}
            <button
              className={styles.primary}
              disabled={
                busy || (step === 2 && (data.available || updating) && !consent)
              }
            >
              {busy
                ? "Só um instante…"
                : step < 2
                  ? "Continuar"
                  : updating
                    ? "Confirmar atualização"
                    : data.available
                      ? "Enviar para ativação"
                      : "Salvar rascunho"}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
        <p className={styles.provider}>
          Serviços de pagamento prestados pelo{" "}
          <a
            href="https://www.asaas.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Asaas
          </a>
          . O envio do cadastro está sujeito à análise e aprovação.
        </p>
      </div>
    </Modal>
  );
}
