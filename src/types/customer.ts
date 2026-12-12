import type { HistoryAppointment } from "./business";
export type CustomerAccount = {
  id: number;
  name: string;
  email: string;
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
  payments: { configured: boolean; environment: string | null };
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
