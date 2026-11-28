-- Встречи между двумя сотрудниками
CREATE TABLE IF NOT EXISTS meetings (
  id SERIAL PRIMARY KEY,
  organizer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  guest_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic VARCHAR(150) NOT NULL,
  description TEXT,
  location VARCHAR(200),
  starts_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meetings_guest ON meetings (guest_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_meetings_organizer ON meetings (organizer_id, starts_at);
