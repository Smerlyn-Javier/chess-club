CREATE TABLE system.write_quotas (
 user_id uuid PRIMARY KEY,
 window_start timestamptz NOT NULL,
 requests integer NOT NULL CHECK(requests > 0)
);
ALTER TABLE system.write_quotas ENABLE ROW LEVEL SECURITY;
