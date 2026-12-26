-- Fungsi internal pengisi tiket acara tidak boleh dipanggil langsung lewat API (sebelumnya bisa oleh anon).
-- Tetap dipakai dari create_division_event & sync_event_attendees (SECURITY DEFINER, wajib events.manage).
REVOKE ALL ON FUNCTION public._populate_event_attendances(uuid, character varying, text) FROM public, anon, authenticated;
