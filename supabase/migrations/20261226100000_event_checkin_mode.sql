-- Cara absensi per acara:
--   display_qr = panitia menampilkan QR acara di layar, anggota memindai (absen mandiri lama)
--   dashboard  = anggota menekan "Absen Sekarang" di dashboard website selama jendela waktu acara
-- Pemindaian QR pribadi anggota oleh panitia tetap berlaku di kedua mode.

ALTER TABLE public.division_events
  ADD COLUMN IF NOT EXISTS checkin_mode text NOT NULL DEFAULT 'display_qr';
ALTER TABLE public.division_events DROP CONSTRAINT IF EXISTS division_events_checkin_mode_check;
ALTER TABLE public.division_events
  ADD CONSTRAINT division_events_checkin_mode_check CHECK (checkin_mode IN ('display_qr', 'dashboard'));

CREATE OR REPLACE FUNCTION public.dashboard_check_in_event(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_applicant uuid;
  v_event record;
  v_now timestamptz := now();
BEGIN
  SELECT id INTO v_applicant FROM public.applicants WHERE user_id = auth.uid() AND status = 'submitted';
  IF v_applicant IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_applicant', 'message', 'Akun ini tidak terdaftar sebagai anggota.');
  END IF;

  SELECT checkin_mode, event_date, end_date INTO v_event FROM public.division_events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found', 'message', 'Acara tidak ditemukan.');
  END IF;
  IF v_event.checkin_mode <> 'dashboard' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'wrong_mode', 'message', 'Acara ini memakai absen dengan memindai QR di lokasi.');
  END IF;
  -- Jendela absen: 30 menit sebelum mulai sampai acara selesai (tanpa jam selesai: 3 jam setelah mulai)
  IF v_now < v_event.event_date - interval '30 minutes' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'too_early', 'message', 'Absen dibuka 30 menit sebelum acara dimulai.');
  END IF;
  IF v_now > coalesce(v_event.end_date, v_event.event_date + interval '3 hours') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'closed', 'message', 'Waktu absen untuk acara ini sudah ditutup.');
  END IF;

  RETURN public._record_event_check_in(p_event_id, v_applicant, 'dashboard');
END;
$$;
REVOKE ALL ON FUNCTION public.dashboard_check_in_event(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.dashboard_check_in_event(uuid) TO authenticated;
