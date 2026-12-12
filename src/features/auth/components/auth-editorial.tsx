import { ArrowUpRight, CalendarCheck2 } from "lucide-react";
import Image from "next/image";
import { BrandMark } from "@/components/brand/brand-mark";
import styles from "../styles/auth.module.css";

export function AuthEditorial() {
  return (
    <aside
      className={styles.editorial}
      aria-label="agenbarber, gestão para quem cuida de cada detalhe"
    >
      <div className={styles.photoFrame}>
        <Image
          src="/images/auth/barbershop.webp"
          alt=""
          fill
          sizes="(max-width: 800px) 100vw, 54vw"
          className={styles.photograph}
          preload
        />
      </div>
      <div className={styles.photoShade} />
      <header className={styles.editorialHeader}>
        <BrandMark light />
        <span className={styles.edition}>GESTÃO COM PERSONALIDADE</span>
      </header>
      <div className={styles.editorialCopy}>
        <span className={styles.kicker}>
          <span /> O SEU TALENTO MERECE MAIS TEMPO.
        </span>
        <h2>
          Você cuida
          <br />
          do estilo.
          <br />
          <em>A gente, da rotina.</em>
        </h2>
        <p>
          Mais organização para o seu negócio.
          <br />
          Mais espaço para fazer o que você faz de melhor.
        </p>
      </div>
      <div className={styles.editorialBottom}>
        <div className={styles.signature}>
          <span className={styles.signatureLine} />
          <span>
            Feito para quem cuida
            <br />
            <strong>de cada detalhe.</strong>
          </span>
        </div>
        <span className={styles.editorialSeal} aria-hidden="true">
          <ArrowUpRight size={22} strokeWidth={1.3} />
        </span>
      </div>
      <div className={styles.detailTag}>
        <CalendarCheck2 size={17} strokeWidth={1.5} aria-hidden="true" />
        <span>Seu negócio, no seu ritmo.</span>
      </div>
    </aside>
  );
}
