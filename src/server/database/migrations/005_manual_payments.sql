CREATE TABLE shop_manual_settings (
  shop_id INTEGER PRIMARY KEY REFERENCES shops(id) ON DELETE CASCADE,
  pix_type TEXT NOT NULL DEFAULT 'EMAIL',
  pix_key TEXT NOT NULL DEFAULT '',
  pix_holder TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  return_days INTEGER NOT NULL DEFAULT 15 CHECK(return_days BETWEEN 1 AND 365),
  expiry_days INTEGER NOT NULL DEFAULT 3 CHECK(expiry_days BETWEEN 1 AND 30),
  return_enabled INTEGER NOT NULL DEFAULT 0 CHECK(return_enabled IN (0,1))
);
ALTER TABLE appointments ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'AT_SHOP';
ALTER TABLE customer_charges ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE customer_charges ADD COLUMN plan_snapshot TEXT;
ALTER TABLE customer_charges ADD COLUMN receipt_reported_at TEXT;
ALTER TABLE customer_charges ADD COLUMN reviewed_at TEXT;
ALTER TABLE customer_charges ADD COLUMN reviewed_by INTEGER REFERENCES users(id);
ALTER TABLE customer_charges ADD COLUMN review_note TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX one_manual_cycle_request ON customer_charges(membership_id)
  WHERE environment='manual' AND state IN ('pending','review','rejected');
CREATE TABLE manual_payment_requests (
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES customer_accounts(id),
  request_key TEXT NOT NULL,
  charge_id TEXT NOT NULL REFERENCES customer_charges(id),
  PRIMARY KEY(shop_id,account_id,request_key)
);
CREATE TABLE customer_reminder_actions (
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('sent','skipped')),
  updated_by INTEGER NOT NULL REFERENCES users(id),
  updated_at TEXT NOT NULL,
  PRIMARY KEY(shop_id,fingerprint)
);
