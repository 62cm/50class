CREATE TABLE IF NOT EXISTS public.rooms (
  id text PRIMARY KEY,
  host_progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  locked boolean NOT NULL DEFAULT false,
  activity_id text NOT NULL DEFAULT 'lobby',
  updated_at bigint NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.participants (
  id text PRIMARY KEY,
  room_id text NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  nickname text NOT NULL DEFAULT '',
  code text NOT NULL DEFAULT '',
  group_name text NOT NULL DEFAULT '',
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  online boolean NOT NULL DEFAULT true,
  updated_at bigint NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS participants_room_device_uidx ON public.participants(room_id, device_id);
CREATE INDEX IF NOT EXISTS participants_room_idx ON public.participants(room_id);

CREATE TABLE IF NOT EXISTS public.event_logs (
  id text PRIMARY KEY,
  room_id text NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  participant_id text,
  stage_or_level text NOT NULL DEFAULT '',
  action_type text NOT NULL DEFAULT '',
  result_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at bigint NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS event_logs_room_created_idx ON public.event_logs(room_id, created_at DESC);
