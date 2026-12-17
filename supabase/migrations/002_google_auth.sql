-- Google Connect: email as canonical pilot identity + optional google_sub link.

ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN google_sub TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique
  ON users(email) WHERE email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique
  ON users(google_sub) WHERE google_sub IS NOT NULL;
