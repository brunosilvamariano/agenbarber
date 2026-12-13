import type { Service } from "./business";
export type BookingShop = {
  name: string;
  slug: string;
  logo_url: string | null;
  contact_url: string | null;
};
export type BookingBarber = {
  id: number;
  name: string;
  specialty: string;
  color: string;
  working_days: number[];
  all_services: number;
  service_ids: number[];
};
export type BookingCatalog = {
  shop: BookingShop & { can_book: boolean; pix_configured: boolean };
  services: Omit<Service, "active">[];
  barbers: BookingBarber[];
  booking_window: { from: string; until: string };
};
export type BookingQuote = {
  benefit: {
    name: string;
    discount_cents: number;
    remaining: number | null;
    until: string;
  } | null;
  slots: string[];
  duration: number;
  total_cents: number;
};
export type BookingReceipt = {
  payment_method: string;
  payable_cents: number;
  outstanding_cents: number;
  payment_status: string;
  plan_name: string | null;
  plan_discount_cents: number;
  reference: string;
  public_name: string;
  phone_suffix: string;
  starts_at: string;
  ends_at: string;
  duration: number;
  total_cents: number;
  status:
    | "scheduled"
    | "confirmed"
    | "in_progress"
    | "completed"
    | "cancelled"
    | "no_show";
  barber_name: string;
  shop: BookingShop;
  services: { name: string; price_cents: number; duration: number }[];
};
