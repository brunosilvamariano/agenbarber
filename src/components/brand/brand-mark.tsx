import { brand } from "@/config/brand";
import { Scissors } from "lucide-react";
import Link from "next/link";
import styles from "./brand-mark.module.css";

export function BrandMark({
  light = false,
  href = "/",
}: {
  light?: boolean;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className={`${styles.mark} ${light ? styles.light : ""}`}
      aria-label={`${brand.name} — início`}
    >
      <span className={styles.icon}>
        <Scissors size={22} strokeWidth={1.4} aria-hidden="true" />
      </span>
      <span>
        {brand.name}
        <span className={styles.dot}>.</span>
      </span>
    </Link>
  );
}
