export type ActivationProfile = Record<
  | "person_type"
  | "name"
  | "email"
  | "document"
  | "birthday"
  | "company_type"
  | "phone"
  | "income"
  | "postal_code"
  | "address"
  | "address_number"
  | "complement"
  | "province",
  string
>;
export type PaymentActivation = {
  state:
    | "not_started"
    | "connected"
    | "draft"
    | "creating"
    | "uncertain"
    | "pending"
    | "approved"
    | "rejected"
    | "needs_update";
  mode: "existing" | "guided";
  available: boolean;
  environment: "sandbox" | "production";
  profile: Partial<ActivationProfile>;
  step: number;
  documents: {
    id: string;
    name: string;
    status: string;
    url: string | null;
    url_expires_at?: string | null;
    url_expired?: boolean;
  }[];
  checks: Record<string, string> | null;
  checked_at: string | null;
  retry_after: number;
  needs_support: boolean;
  error_code: string | null;
  consent_version: string;
};
export type PlatformPayments = {
  configured: boolean;
  environment: "sandbox" | "production";
  enabled: boolean;
  baas_confirmed: boolean;
  account_name: string | null;
  callback_ready: boolean;
  updated_at: string | null;
  activations: {
    shop_id: number;
    shop_name: string;
    state: PaymentActivation["state"];
    environment: string | null;
    provider_id: string | null;
    error_code: string | null;
    updated_at: string;
    wallet_enabled: number;
  }[];
};
