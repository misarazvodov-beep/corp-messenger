ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS thread_root_id BIGINT REFERENCES messages(id) ON DELETE CASCADE;

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS also_in_room BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_messages_thread
  ON messages (thread_root_id, created_at);
