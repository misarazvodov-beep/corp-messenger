-- Закреп только для себя
ALTER TABLE room_members ADD COLUMN IF NOT EXISTS my_pinned_message_id BIGINT REFERENCES messages(id) ON DELETE SET NULL;
