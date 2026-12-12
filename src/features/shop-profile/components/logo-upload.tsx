"use client";
import { useId, useState, type ChangeEvent } from "react";
import { ImagePlus, Scissors, Upload, X } from "lucide-react";
import styles from "../styles/profile.module.css";

export function LogoUpload({
  value,
  onChange,
  disabled = false,
}: {
  value?: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 4 * 1024 * 1024
    ) {
      setError("Use JPG, PNG ou WebP de até 4 MB.");
      return;
    }
    setReading(true);
    try {
      const result = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () =>
          reject(new Error("Não foi possível abrir a imagem."));
        reader.readAsDataURL(file);
      });
      onChange(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }
  return (
    <div className={styles.upload}>
      <div className={styles.preview}>
        {value ? (
          <img
            src={value}
            width={80}
            height={80}
            alt="Prévia da logo da barbearia"
          />
        ) : (
          <Scissors size={30} strokeWidth={1.6} aria-hidden="true" />
        )}
      </div>
      <div className={styles.uploadContent}>
        <strong>
          Logo da barbearia <span>opcional</span>
        </strong>
        <p>
          JPG, PNG ou WebP · até 4 MB.
          <br />
          Ajuste automático para 512 × 512, sem distorcer.
        </p>
        <div className={styles.uploadActions}>
          <input
            id={id}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={disabled || reading}
            onChange={choose}
            aria-label="Enviar logo da barbearia"
            aria-describedby={`${id}-error`}
          />
          <label
            htmlFor={id}
            className={styles.uploadButton}
            aria-disabled={disabled || reading}
          >
            {value ? <ImagePlus size={16} /> : <Upload size={16} />}
            {reading ? "Abrindo…" : value ? "Trocar imagem" : "Enviar imagem"}
          </label>
          {value && (
            <button
              type="button"
              className={styles.remove}
              disabled={disabled || reading}
              onClick={() => onChange(null)}
              aria-label="Remover logo"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>
      <span
        id={`${id}-error`}
        className={styles.uploadError}
        role={error ? "alert" : undefined}
      >
        {error}
      </span>
    </div>
  );
}
