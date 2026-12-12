CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;
CREATE UNIQUE INDEX one_platform_admin ON users(role) WHERE role='admin';
ALTER TABLE barbers ADD CONSTRAINT barber_shop_identity UNIQUE(id,shop_id);
ALTER TABLE clients ADD CONSTRAINT client_shop_identity UNIQUE(id,shop_id);
ALTER TABLE customer_accounts ADD CONSTRAINT customer_shop_identity UNIQUE(id,shop_id);
ALTER TABLE customer_plans ADD CONSTRAINT plan_shop_identity UNIQUE(id,shop_id);
ALTER TABLE appointments ADD CONSTRAINT appointment_barber_tenant FOREIGN KEY(barber_id,shop_id) REFERENCES barbers(id,shop_id);
ALTER TABLE appointments ADD CONSTRAINT appointment_client_tenant FOREIGN KEY(client_id,shop_id) REFERENCES clients(id,shop_id);
ALTER TABLE barber_blocks ADD CONSTRAINT block_barber_tenant FOREIGN KEY(barber_id,shop_id) REFERENCES barbers(id,shop_id);
ALTER TABLE customer_memberships ADD CONSTRAINT membership_customer_tenant FOREIGN KEY(account_id,shop_id) REFERENCES customer_accounts(id,shop_id);
ALTER TABLE customer_memberships ADD CONSTRAINT membership_plan_tenant FOREIGN KEY(plan_id,shop_id) REFERENCES customer_plans(id,shop_id);
ALTER TABLE customer_charges ADD CONSTRAINT charge_customer_tenant FOREIGN KEY(account_id,shop_id) REFERENCES customer_accounts(id,shop_id);
CREATE FUNCTION booking_timestamp(value TEXT) RETURNS TIMESTAMP
LANGUAGE SQL IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT make_timestamp(substring(value,1,4)::int,substring(value,6,2)::int,substring(value,9,2)::int,substring(value,12,2)::int,substring(value,15,2)::int,0);
$$;
ALTER TABLE appointments ADD CONSTRAINT appointment_interval CHECK(ends_at>starts_at AND duration>0 AND total_cents>=0);
ALTER TABLE appointments ADD CONSTRAINT no_barber_overlap EXCLUDE USING gist
  (barber_id WITH =, tsrange(booking_timestamp(starts_at),booking_timestamp(ends_at),'[)') WITH &&)
  WHERE (status NOT IN ('cancelled','no_show'));
ALTER TABLE appointments ADD CONSTRAINT no_client_overlap EXCLUDE USING gist
  (client_id WITH =, tsrange(booking_timestamp(starts_at),booking_timestamp(ends_at),'[)') WITH &&)
  WHERE (status NOT IN ('cancelled','no_show'));
ALTER TABLE barber_blocks ADD CONSTRAINT no_block_overlap EXCLUDE USING gist
  (barber_id WITH =, date WITH =, int4range(starts,ends,'[)') WITH &&);
