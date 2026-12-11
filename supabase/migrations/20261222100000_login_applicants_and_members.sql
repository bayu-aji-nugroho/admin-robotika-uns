-- Gerbang login website saat OPREC ditutup: anggota diterima & admin aktif (dashboard penuh),
-- serta semua pendaftar OPREC apa pun statusnya (dashboard terbatas: Pengumuman, Data Diri, Nilai).
CREATE OR REPLACE FUNCTION public.am_i_login_allowed()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce((
      SELECT public.oprec_open_from_schedule(s.is_oprec, s.oprec_open_at, s.oprec_close_at)
      FROM public.admin_settings s WHERE s.id = 1
    ), false)
    -- OPREC ditutup: anggota diterima & admin aktif, serta semua pendaftar OPREC (dashboard terbatas)
    OR public.is_member()
    OR EXISTS (SELECT 1 FROM public.applicants a WHERE a.user_id = auth.uid());
$function$;
