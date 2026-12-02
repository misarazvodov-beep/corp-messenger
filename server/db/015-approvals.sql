CREATE TABLE IF NOT EXISTS approvals (
  id BIGSERIAL PRIMARY KEY,
  type VARCHAR(24) NOT NULL DEFAULT 'other' CHECK (type IN ('vacation', 'day_off', 'business_trip', 'purchase', 'access', 'other')),
  title VARCHAR(180) NOT NULL,
  description TEXT,
  amount VARCHAR(80),
  date_from DATE,
  date_to DATE,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  approver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  decision_comment TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS approval_id BIGINT REFERENCES approvals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_approvals_users ON approvals (approver_id, requester_id, status);
