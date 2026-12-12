export type PixDestination = {
  version: string;
  key_type: string;
  key_masked: string;
  holder_name: string;
  bank_name: string;
  verified_at: string;
};
export type WalletTransfer = {
  id: string;
  amount_cents: number;
  estimated_fee_cents: number;
  fee_cents: number | null;
  net_cents: number | null;
  state: string;
  holder_name: string;
  bank_name: string;
  key_type: string;
  key_masked: string;
  created_at: string;
  updated_at: string;
  expires: number;
  receipt_url: string | null;
  awaiting_authorization: boolean;
  environment: string;
};
export type ShopWallet = {
  connected: boolean;
  access: "ready" | "not_connected" | "permissions_required" | "unavailable";
  approved?: boolean;
  balance_cents: number | null;
  environment?: string;
  checked_at?: string;
  destination: PixDestination | null;
  transfers: WalletTransfer[];
  unresolved?: boolean;
};
export type WalletStatement = {
  start: string;
  finish: string;
  offset: number;
  has_more: boolean;
  items: {
    id: string;
    date: string;
    description: string;
    type: string;
    value_cents: number;
    balance_cents: number;
  }[];
};
