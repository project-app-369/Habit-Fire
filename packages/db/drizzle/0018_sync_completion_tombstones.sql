-- Cloud sync: un-ticking a habit or task deletes its completion_logs row. Leave a tombstone (like tasks/habits/projects
-- in 0016) so merging with another device's copy does not bring the tick back.
CREATE TRIGGER "completion_logs_tombstone" AFTER DELETE ON "completion_logs" FOR EACH ROW EXECUTE FUNCTION hf_tombstone_row();
