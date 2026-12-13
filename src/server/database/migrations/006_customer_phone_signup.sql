-- E-mail is optional for phone-based customer accounts. Existing addresses remain intact.
ALTER TABLE customer_accounts ALTER COLUMN email DROP NOT NULL;
