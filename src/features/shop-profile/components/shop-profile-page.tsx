"use client";
import { useState, type FormEvent } from "react";
import { usePlatform } from "@/components/providers/platform-provider";
import { api } from "@/lib/api";
import { LogoUpload } from "./logo-upload";
import { Check, LoaderCircle, Store } from "lucide-react";
import styles from "../styles/profile.module.css";
import { useRouter } from "next/navigation";
import { PublicLinkCard } from "./public-link-card";
import { PhoneField } from "@/components/ui/phone-field";

export function ShopProfilePage() {
  const router = useRouter();
  const { me, refresh, setToast } = usePlatform();
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/business/profile", "PUT", {
        name: fields.get("name"),
        phone: fields.get("phone"),
        ...(logo !== undefined ? { logo } : {}),
      });
      await refresh();
      router.refresh();
      setLogo(undefined);
      setToast("Identidade da barbearia atualizada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!me?.shop) return null;
  return (
    <>
      <PublicLinkCard />
      <section className={`panel ${styles.profile}`}>
        <div className="panel-heading">
          <div>
            <h2>Identidade da barbearia</h2>
            <p>É assim que seu negócio aparece no seu painel.</p>
          </div>
          <Store size={24} />
        </div>
        <form onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy}>
            <LogoUpload
              value={logo === undefined ? me.shop.logo_url : logo}
              onChange={setLogo}
              disabled={busy}
            />
            <div className={styles.fields}>
              <label>
                Nome da barbearia
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={120}
                  defaultValue={me.shop.name}
                  autoComplete="organization"
                />
              </label>
              <label>
                Telefone com DDD
                <PhoneField
                  name="phone"
                  required
                  maxLength={30}
                  defaultValue={me.shop.phone}
                  autoComplete="tel"
                />
              </label>
            </div>
          </fieldset>
          <p className={styles.note}>
            A logo é ajustada automaticamente, preservando as proporções. O
            endereço de acesso permanece o mesmo.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? (
                <LoaderCircle size={18} className="operations-spinner" />
              ) : (
                <Check size={18} />
              )}
              {busy ? "Salvando…" : "Salvar alterações"}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
