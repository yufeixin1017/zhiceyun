-- 智测云 V2 国赛升级迁移（幂等可重复执行）
-- 仅在缺失列时新增字段，不修改或删除已有数据。

USE zhiceyun;

-- Helper pattern: quizzes.ai_diagnosis
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quizzes' AND COLUMN_NAME = 'ai_diagnosis'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE quizzes ADD COLUMN ai_diagnosis JSON NULL AFTER published_at', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- quizzes.generation_trace
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quizzes' AND COLUMN_NAME = 'generation_trace'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE quizzes ADD COLUMN generation_trace JSON NULL AFTER ai_diagnosis', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- questions.rubric
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'questions' AND COLUMN_NAME = 'rubric'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE questions ADD COLUMN rubric JSON NULL AFTER knowledge_point', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- questions.bloom_level
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'questions' AND COLUMN_NAME = 'bloom_level'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE questions ADD COLUMN bloom_level VARCHAR(20) NULL AFTER rubric', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- questions.critic_note
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'questions' AND COLUMN_NAME = 'critic_note'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE questions ADD COLUMN critic_note TEXT NULL AFTER bloom_level', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- answers.ai_feedback
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'answers' AND COLUMN_NAME = 'ai_feedback'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE answers ADD COLUMN ai_feedback TEXT NULL AFTER is_correct', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- answers.rubric_details
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'answers' AND COLUMN_NAME = 'rubric_details'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE answers ADD COLUMN rubric_details JSON NULL AFTER ai_feedback', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- answers.confidence
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'answers' AND COLUMN_NAME = 'confidence'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE answers ADD COLUMN confidence VARCHAR(20) NULL AFTER rubric_details', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- answers.teacher_reviewed
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'answers' AND COLUMN_NAME = 'teacher_reviewed'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE answers ADD COLUMN teacher_reviewed TINYINT(1) NOT NULL DEFAULT 0 AFTER confidence', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- answers.teacher_comment
SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'answers' AND COLUMN_NAME = 'teacher_comment'
);
SET @sql_stmt = IF(@col_exists = 0, 'ALTER TABLE answers ADD COLUMN teacher_comment TEXT NULL AFTER teacher_reviewed', 'SELECT 1');
PREPARE stmt FROM @sql_stmt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT IGNORE INTO schema_migrations (version)
VALUES ('005_national_upgrades');
