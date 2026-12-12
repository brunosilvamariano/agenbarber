CREATE TABLE auth_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,until BIGINT NOT NULL);
CREATE INDEX auth_limits_expiry ON auth_limits(until);
