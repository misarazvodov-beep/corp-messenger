-- Файлы в сообщениях: ссылка и название
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS file_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS file_name VARCHAR(200);
