-- 扩容 quizzes.source_content 字段为 MEDIUMTEXT，以支持最高 30,000 字长课件内容（幂等可重复执行）。

USE zhiceyun;

ALTER TABLE quizzes MODIFY COLUMN source_content MEDIUMTEXT NOT NULL;

INSERT IGNORE INTO schema_migrations (version)
VALUES ('006_expand_source_content');
