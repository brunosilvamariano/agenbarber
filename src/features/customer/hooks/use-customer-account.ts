"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { CustomerAccount } from "@/types/customer";
export function useCustomerAccount(slug: string) {
  const [account, setAccount] = useState<CustomerAccount | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    api<{ account: CustomerAccount | null }>(`/customer/${slug}/session`)
      .then((result) => {
        if (alive) setAccount(result.account);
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
  }, [slug]);
  async function logout() {
    await api(`/customer/${slug}/session`, "DELETE");
    setAccount(null);
  }
  return { account, setAccount, loading, error, logout };
}
