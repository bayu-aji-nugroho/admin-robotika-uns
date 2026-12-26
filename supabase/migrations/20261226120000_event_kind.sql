-- Kategori acara: 'absen' (default) atau 'acara'. Cara kerja tiket & absensi sama, hanya pembeda.
-- Data lama terisi 'acara', acara baru default 'absen'.
ALTER TABLE public.division_events
  ADD COLUMN IF NOT EXISTS event_kind text NOT NULL DEFAULT 'acara';
ALTER TABLE public.division_events ALTER COLUMN event_kind SET DEFAULT 'absen';
ALTER TABLE public.division_events DROP CONSTRAINT IF EXISTS division_events_event_kind_check;
ALTER TABLE public.division_events
  ADD CONSTRAINT division_events_event_kind_check CHECK (event_kind IN ('absen', 'acara'));
