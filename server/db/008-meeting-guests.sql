-- Несколько участников встречи и длительность
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 60;
ALTER TABLE meetings ALTER COLUMN guest_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS meeting_guests (
  meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  PRIMARY KEY (meeting_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_meeting_guests_user ON meeting_guests (user_id);

INSERT INTO meeting_guests (meeting_id, user_id, status)
SELECT id, guest_id, status FROM meetings WHERE guest_id IS NOT NULL
ON CONFLICT DO NOTHING;
