export type ReminderStatus = "pending" | "sent" | "skipped";
export type Reminder = {
  id: number;
  client_id: number;
  client_name: string;
  client_phone: string;
  barber_name: string;
  barber_color: string;
  starts_at: string;
  ends_at: string;
  status: "scheduled" | "confirmed";
  services: string[];
  fingerprint: string;
  reminder_status: ReminderStatus;
  handled_at: string | null;
  message: string;
  whatsapp_url: string | null;
};
export type RemindersData = {
  date: string;
  today: string;
  tomorrow: string;
  counts: Record<ReminderStatus | "total", number>;
  items: Reminder[];
};
