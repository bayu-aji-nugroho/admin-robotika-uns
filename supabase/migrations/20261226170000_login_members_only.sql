-- OPREC ditutup: hanya anggota diterima, admin aktif (whitelist admin), dan email di applicant_email_whitelist
-- yang boleh login ke website. Pendaftar lain (belum/tidak lolos) mendapat "Error 1103-U23".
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
    OR public.is_member()
    OR EXISTS (
      SELECT 1 FROM public.applicant_email_whitelist w
      WHERE w.email = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
    );
$function$;
