"use client";
import { useBusiness } from "./business-provider";
import { usePlatform } from "@/components/providers/platform-provider";
import { dashboardPath } from "@/lib/routes";
import Link from "next/link";
import { LockKeyhole, RefreshCw } from "lucide-react";
export function BusinessState() {
  const { loading, error, canManage, load } = useBusiness();
  const { me } = usePlatform();
  return (
    <>
      {!canManage && (
        <div className="operations-notice">
          <LockKeyhole size={18} />
          <div>
            <strong>Seu histórico continua aqui.</strong>
            <p>Ative sua assinatura para cadastrar e alterar sua rotina.</p>
          </div>
          <Link href={dashboardPath("owner", me?.shop?.slug, "subscription")}>
            Ver assinatura
          </Link>
        </div>
      )}
      {loading && (
        <div className="operations-loading" role="status">
          Preparando sua rotina…
        </div>
      )}
      {error && (
        <div className="operations-notice error" role="alert">
          <span>{error}</span>
          <button onClick={() => void load().catch(() => {})}>
            <RefreshCw size={16} /> Tentar novamente
          </button>
        </div>
      )}
    </>
  );
}
