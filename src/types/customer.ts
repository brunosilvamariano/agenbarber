import type { HistoryAppointment } from "./business";
export type CustomerAccount = {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  birthday: string | null;
};
export type CustomerPlan = {
  id: number;
  name: string;
  description: string;
  price_cents: number;
  weekdays: number[];
  service_ids: number[];
  max_uses: number | null;
  active?: number;
  services?: { id: number; name: string }[];
};
export type CustomerCharge = {
  cycle_from?: string | null;
  cycle_until?: string | null;
  receipt_reported_at?: string | null;
  reviewed_at?: string | null;
  review_note?: string;
  reference?: string;
  id: string;
  appointment_id: number | null;
  membership_id: string | null;
  amount_cents: number;
  due_date: string;
  state: string;
  billing_type: string;
  environment: string;
  invoice_url: string | null;
};
export type CustomerMembership = {
  environment: string;
  id: string;
  state: string;
  plan: CustomerPlan;
  cycles: {
    id: string;
    state: string;
    cycle_from: string | null;
    cycle_until: string | null;
    amount_cents: number;
    due_date: string;
    used: number;
    max_uses: number | null;
  }[];
};
export type CustomerVisit = HistoryAppointment & {
  payable_cents: number;
  outstanding_cents: number;
  payment_status: string;
  plan_name: string | null;
  plan_discount_cents: number;
};
export type CustomerOverview = {
  account: CustomerAccount;
  visits: CustomerVisit[];
  plans: CustomerPlan[];
  memberships: CustomerMembership[];
  charges: CustomerCharge[];
  payments: {
    configured: boolean;
    environment: string | null;
    pix_configured: boolean;
  };
};
export type PaymentConnection = {
  configured: boolean;
  environment: string;
  webhook_url: string | null;
  webhook_token: string | null;
  connected_at: string | null;
  last_webhook_at: string | null;
};
export type ShopFinance = {
  connection: PaymentConnection;
  charges: (CustomerCharge & { customer_name: string })[];
  memberships: {
    id: string;
    state: string;
    customer_name: string;
    plan: CustomerPlan;
  }[];
};
export type ManualSettings = {
  pix_type: string;
  pix_key: string;
  pix_holder: string;
  whatsapp: string;
  pix_configured: boolean;
  return_days: number;
  expiry_days: number;
  return_enabled: number | boolean;
};
export type ManualFinance = {
  settings: ManualSettings;
  charges: (CustomerCharge & {
    customer_name: string;
    starts_at: string | null;
    plan_name: string | null;
  })[];
  unpaid_visits: {
    id: number;
    customer_name: string;
    starts_at: string;
    payment_method: string;
    outstanding_cents: number;
  }[];
  legacy_subscriptions: number;
};
export type ManualPayment = CustomerCharge & {
  pix: { type: string; key: string; holder: string } | null;
  whatsapp_url: string | null;
};
