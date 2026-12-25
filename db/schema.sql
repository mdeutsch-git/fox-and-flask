-- Apply once to each isolated database before enabling the functions.
-- The old fox_household table is deliberately never read by the API.
BEGIN;
CREATE TABLE IF NOT EXISTS fox_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer text NOT NULL,
  subject text NOT NULL,
  email text UNIQUE NOT NULL,
  UNIQUE (issuer, subject)
);
CREATE TABLE IF NOT EXISTS fox_cabinet (
  id integer PRIMARY KEY CHECK (id = 1),
  rev integer NOT NULL DEFAULT 0,
  data jsonb NOT NULL DEFAULT '{"stock":[],"list":[],"imports":[]}'
);
INSERT INTO fox_cabinet(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS fox_personal (
  member_id uuid PRIMARY KEY REFERENCES fox_members,
  rev integer NOT NULL DEFAULT 0,
  data jsonb NOT NULL DEFAULT '{"name":"Member","fav":[],"ratings":{},"notes":{},"history":[]}'
);
CREATE TABLE IF NOT EXISTS fox_scan_usage (
  member_id uuid NOT NULL REFERENCES fox_members,
  day date NOT NULL,
  used integer NOT NULL CHECK (used > 0),
  PRIMARY KEY(member_id, day)
);
CREATE TABLE IF NOT EXISTS fox_legacy_import (
  id integer PRIMARY KEY CHECK(id = 1),
  fingerprint text NOT NULL
);
COMMIT;
