export type Shop = {
  id: number;
  name: string;
  slug: string;
  logo_url?: string | null;
  owner?: string;
  email?: string;
  phone: string;
  status: string;
  expires_at: string | null;
  created_at: string;
};
export type Payment = {
  id: number;
  shop_id: number;
  shop_name?: string;
  owner?: string;
  amount: number;
  status: string;
  note: string;
  created_at: string;
};
export type SettingsData = {
  pixKey?: string;
  pixName?: string;
  pixBank?: string;
};
export type Me = {
  user: { name: string; email: string; role: string };
  shop: Shop | null;
  payments: Payment[];
  settings: SettingsData;
};
export type AdminData = {
  shops: Shop[];
  payments: Payment[];
  settings: SettingsData;
  audit: { id: number; name: string; action: string; created_at: string }[];
};
