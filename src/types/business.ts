export type Service = {
  id: number;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  duration: number;
  active: number;
};
export type Barber = {
  id: number;
  name: string;
  phone: string;
  specialty: string;
  color: string;
  working_days: number[];
  opens: number;
  closes: number;
  break_start: number | null;
  break_end: number | null;
  all_services: number;
  service_ids: number[];
  active: number;
};
export type Client = {
  id: number;
  name: string;
  phone: string;
  email: string;
  notes: string;
  birthday: string | null;
  active: number;
  visits: number;
  last_visit: string | null;
  created_at: string;
};
export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";
export type Appointment = {
  payment_method: string;
  payable_cents: number;
  outstanding_cents: number;
  payment_status: string;
  plan_name: string | null;
  plan_discount_cents: number;
  source: "internal" | "online";
  id: number;
  client_id: number;
  barber_id: number;
  client_name: string;
  client_phone: string;
  barber_name: string;
  barber_color: string;
  starts_at: string;
  ends_at: string;
  duration: number;
  total_cents: number;
  status: AppointmentStatus;
  notes: string;
  version: number;
  services: {
    service_id: number;
    name: string;
    duration: number;
    price_cents: number;
  }[];
};
export type Block = {
  series_id: string | null;
  series_start: string | null;
  series_end: string | null;
  series_count: number;
  all_day: number | null;
  id: number;
  barber_id: number;
  barber_name: string;
  barber_color: string;
  date: string;
  starts: number;
  ends: number;
  reason: string;
};
export type BusinessCatalog = {
  services: Service[];
  barbers: Barber[];
  clients: Client[];
};
export type ScheduleData = {
  appointments: Appointment[];
  blocks: Block[];
  upcoming: Appointment[];
};
export type HistoryAppointment = Omit<
  Appointment,
  "client_name" | "client_phone" | "barber_color"
>;
