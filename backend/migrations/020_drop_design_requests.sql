-- Design requests were replaced by copying a component ID into Claude or Codex. Remove the tables where a
-- development database already created them.
DROP TABLE IF EXISTS design_requests;
DROP TABLE IF EXISTS design_workers;
DELETE FROM schema_versions WHERE version = '018_design_requests.sql';
