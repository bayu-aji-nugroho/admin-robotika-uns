-- Gerbang login website: saat OPREC ditutup hanya anggota diterima & admin aktif (is_member) yang boleh masuk.
-- Sisa OPREC (aturan lama, aktif lagi bila ingin): pendaftar yang sudah submit & email whitelist pendaftar.
--   OR EXISTS (SELECT 1 FROM public.applicants a WHERE a.user_id = auth.uid() AND a.status = 'submitted')
--   OR EXISTS (SELECT 1 FROM public.applicant_email_whitelist w WHERE w.email = lower(btrim(coalesce(auth.jwt() ->> 'email', ''))))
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
    -- OPREC ditutup: website khusus anggota diterima & admin aktif
    OR public.is_member();
$function$;
