-- 0007: match the event and contact intake to the QA contract.
-- shipsite_events gains occurred_at + sid (id is "evt_" + 16 hex).
-- shipsite_contact_messages gains path + payload JSON (id "msg_" + 16 hex);
-- the older flat columns keep receiving the same values for the inbox.
ALTER TABLE shipsite_events ADD COLUMN occurred_at INTEGER;
ALTER TABLE shipsite_events ADD COLUMN sid TEXT;
ALTER TABLE shipsite_contact_messages ADD COLUMN path TEXT;
ALTER TABLE shipsite_contact_messages ADD COLUMN payload TEXT;
