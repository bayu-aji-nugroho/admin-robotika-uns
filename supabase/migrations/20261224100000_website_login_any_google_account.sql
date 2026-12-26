-- Gerbang pertama login website. Saat OPREC ditutup semua akun Google (SSO/Gmail) boleh mencoba masuk;
-- gerbang kedua (am_i_login_allowed) hanya meloloskan anggota, admin, dan yang pernah mendaftar OPREC.
-- Saat OPREC dibuka tetap SSO / whitelist (aturan pendaftaran).
CREATE OR REPLACE FUNCTION public.am_i_website_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.is_applicant_email_allowed(auth.jwt() ->> 'email')
    OR public.is_active_admin()
    OR EXISTS (SELECT 1 FROM public.applicants a WHERE a.user_id = auth.uid())
    -- OPREC ditutup: SSO maupun Gmail boleh mencoba masuk; yang tidak pernah mendaftar
    -- ditolak oleh am_i_login_allowed dengan pesan "tidak terdaftar"
    OR NOT coalesce((
      SELECT public.oprec_open_from_schedule(s.is_oprec, s.oprec_open_at, s.oprec_close_at)
      FROM public.admin_settings s WHERE s.id = 1
    ), false);
$function$;
