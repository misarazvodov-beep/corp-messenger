-- Действия над сообщениями: ответ, правка, удаление, пересылка, закреп
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS reply_to_id BIGINT REFERENCES messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS forwarded_from VARCHAR(100);

ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS pinned_message_id BIGINT REFERENCES messages(id) ON DELETE SET NULL;
