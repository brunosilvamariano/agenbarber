CREATE TABLE shop_pix_destinations (
  shop_id INTEGER PRIMARY KEY REFERENCES shops(id),
  environment TEXT NOT NULL CHECK(environment IN ('sandbox','production')),
  version TEXT NOT NULL,
  details_secret TEXT NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by INTEGER NOT NULL REFERENCES users(id)
);

CREATE TABLE shop_transfers (
  id TEXT PRIMARY KEY,
  shop_id INTEGER NOT NULL REFERENCES shops(id),
  environment TEXT NOT NULL CHECK(environment IN ('sandbox','production')),
  destination_version TEXT NOT NULL,
  destination_secret TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  estimated_fee_cents INTEGER NOT NULL CHECK(estimated_fee_cents >= 0),
  fee_cents INTEGER CHECK(fee_cents >= 0),
  net_cents INTEGER,
  external_reference TEXT UNIQUE NOT NULL,
  provider_id TEXT,
  state TEXT NOT NULL DEFAULT 'prepared' CHECK(state IN ('prepared','sending','uncertain','pending','processing','scheduled','blocked','done','failed','cancelled')),
  expires BIGINT NOT NULL,
  confirmed_by INTEGER REFERENCES users(id),
  confirmed_at TIMESTAMPTZ,
  provider_checked BIGINT,
  authorized INTEGER,
  receipt_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX shop_transfer_provider ON shop_transfers(shop_id,environment,provider_id) WHERE provider_id IS NOT NULL;
CREATE INDEX shop_transfer_history ON shop_transfers(shop_id,environment,created_at DESC);
CREATE UNIQUE INDEX shop_transfer_unresolved ON shop_transfers(shop_id,environment) WHERE state IN ('sending','uncertain');
ALTER TABLE payment_activations ADD COLUMN wallet_key_secret TEXT;
ALTER TABLE payment_activations ADD COLUMN wallet_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payment_activations ADD COLUMN wallet_key_creating BIGINT NOT NULL DEFAULT 0;
ALTER TABLE payment_platform ADD COLUMN transfer_auth_secret TEXT;
