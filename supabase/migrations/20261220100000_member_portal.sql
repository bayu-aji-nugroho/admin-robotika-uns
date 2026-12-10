-- Portal anggota di website: uang kas per anggota, peminjaman ruang/barang (+ SE), jadwal ruang sekre.
-- Anggota = pendaftar berstatus diterima, atau admin aktif (admin juga boleh memakai website anggota).
-- Izin baru: 'kas.manage' (Kelola uang kas) dan 'loans.manage' (Kelola peminjaman).

ALTER TABLE public.admin_roles DROP CONSTRAINT IF EXISTS admin_roles_permissions_known;
ALTER TABLE public.admin_roles ADD CONSTRAINT admin_roles_permissions_known CHECK (
  permissions <@ ARRAY[
    'applicants.view', 'applicants.assess', 'applicants.delete', 'oprec.settings',
    'interview.manage', 'interview.schedule', 'interview.sessions', 'announcements.send',
    'events.manage', 'grades.manage', 'roles.assign_limited', 'viewer.readonly',
    'kas.manage', 'loans.manage'
  ]::text[]
);

-- Id pendaftar milik pengguna yang login (null bila bukan pendaftar)
CREATE OR REPLACE FUNCTION public.my_applicant_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id FROM public.applicants a WHERE a.user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_active_admin() OR EXISTS (
    SELECT 1 FROM public.applicants a
    JOIN public.assessments s ON s.applicant_id = a.id
    WHERE a.user_id = auth.uid() AND s.status = 'diterima'
  );
$$;

-- Boleh login di website: email SSO / whitelist pendaftar, atau admin aktif (email apa pun)
CREATE OR REPLACE FUNCTION public.am_i_website_user()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_applicant_email_allowed(auth.jwt() ->> 'email') OR public.is_active_admin();
$$;

-- Ringkasan peran untuk website
CREATE OR REPLACE FUNCTION public.my_member_profile()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'is_member', public.is_member(),
    'is_admin', public.is_active_admin(),
    'admin_name', (SELECT coalesce(aw.full_name, split_part(aw.email, '@', 1)) FROM public.admin_whitelist aw WHERE aw.id = public.current_admin_id()),
    'applicant_id', a.id,
    'full_name', a.full_name,
    'nim', a.nim,
    'division', d.name
  )
  FROM (SELECT 1) one
  LEFT JOIN public.applicants a ON a.user_id = auth.uid()
  LEFT JOIN public.assessments s ON s.applicant_id = a.id AND s.status = 'diterima'
  LEFT JOIN public.divisions d ON d.id::text = s.accepted_division_id::text;
$$;

REVOKE ALL ON FUNCTION public.my_applicant_id(), public.is_member(), public.am_i_website_user(), public.my_member_profile() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_applicant_id(), public.is_member(), public.am_i_website_user(), public.my_member_profile() TO authenticated;

-- ---------------------------------------------------------------------------
-- Pengaturan portal (satu baris)
CREATE TABLE IF NOT EXISTS public.member_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  dues_amount integer NOT NULL DEFAULT 0 CHECK (dues_amount >= 0),
  dues_start_month date,
  loan_se_path text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.member_settings (id) VALUES (1) ON CONFLICT DO NOTHING;
ALTER TABLE public.member_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_settings FROM anon, authenticated;
GRANT SELECT ON public.member_settings TO authenticated;
DROP POLICY IF EXISTS member_settings_select ON public.member_settings;
CREATE POLICY member_settings_select ON public.member_settings FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.set_dues_settings(p_amount integer, p_start_month date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_admin_permission('kas.manage') THEN
    RAISE EXCEPTION 'Akses ditolak: Role Anda tidak memiliki hak kelola uang kas.';
  END IF;
  IF p_amount IS NULL OR p_amount < 0 THEN RAISE EXCEPTION 'Nominal kas tidak valid.'; END IF;
  UPDATE public.member_settings
     SET dues_amount = p_amount, dues_start_month = date_trunc('month', p_start_month)::date, updated_at = now()
   WHERE id = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_loan_se_path(p_path text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_admin_permission('loans.manage') THEN
    RAISE EXCEPTION 'Akses ditolak: Role Anda tidak memiliki hak kelola peminjaman.';
  END IF;
  UPDATE public.member_settings SET loan_se_path = nullif(btrim(coalesce(p_path, '')), ''), updated_at = now() WHERE id = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.set_dues_settings(integer, date), public.set_loan_se_path(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_dues_settings(integer, date), public.set_loan_se_path(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Uang kas: satu baris = anggota sudah bayar untuk bulan tersebut
CREATE TABLE IF NOT EXISTS public.member_dues (
  applicant_id uuid NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  period date NOT NULL CHECK (period = date_trunc('month', period)::date),
  paid_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES public.admin_whitelist(id) ON DELETE SET NULL,
  PRIMARY KEY (applicant_id, period)
);
ALTER TABLE public.member_dues ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_dues FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.member_dues TO authenticated;

DROP POLICY IF EXISTS member_dues_select ON public.member_dues;
CREATE POLICY member_dues_select ON public.member_dues FOR SELECT TO authenticated
  USING (applicant_id = public.my_applicant_id() OR public.is_active_admin());
DROP POLICY IF EXISTS member_dues_insert ON public.member_dues;
CREATE POLICY member_dues_insert ON public.member_dues FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission('kas.manage') AND recorded_by = public.current_admin_id());
DROP POLICY IF EXISTS member_dues_delete ON public.member_dues;
CREATE POLICY member_dues_delete ON public.member_dues FOR DELETE TO authenticated
  USING (public.has_admin_permission('kas.manage'));

-- ---------------------------------------------------------------------------
-- Peminjaman ruang (sekre) / barang
CREATE TABLE IF NOT EXISTS public.loan_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_name text NOT NULL CHECK (char_length(btrim(requester_name)) BETWEEN 2 AND 120),
  kind text NOT NULL CHECK (kind IN ('ruang', 'barang')),
  item text CHECK (item IS NULL OR char_length(item) <= 200),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  purpose text NOT NULL CHECK (char_length(btrim(purpose)) BETWEEN 3 AND 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note text CHECK (admin_note IS NULL OR char_length(admin_note) <= 500),
  decided_by uuid REFERENCES public.admin_whitelist(id) ON DELETE SET NULL,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  CHECK (kind = 'ruang' OR char_length(btrim(coalesce(item, ''))) >= 2)
);
CREATE INDEX IF NOT EXISTS loan_requests_room_idx ON public.loan_requests (start_at) WHERE kind = 'ruang' AND status = 'approved';
ALTER TABLE public.loan_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.loan_requests FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.loan_requests TO authenticated;

DROP POLICY IF EXISTS loan_requests_select ON public.loan_requests;
CREATE POLICY loan_requests_select ON public.loan_requests FOR SELECT TO authenticated
  USING (requester_id = auth.uid() OR public.is_active_admin());
DROP POLICY IF EXISTS loan_requests_insert ON public.loan_requests;
CREATE POLICY loan_requests_insert ON public.loan_requests FOR INSERT TO authenticated
  WITH CHECK (public.is_member() AND requester_id = auth.uid() AND status = 'pending'
              AND decided_by IS NULL AND decided_at IS NULL AND admin_note IS NULL);
DROP POLICY IF EXISTS loan_requests_update ON public.loan_requests;
CREATE POLICY loan_requests_update ON public.loan_requests FOR UPDATE TO authenticated
  USING (public.has_admin_permission('loans.manage'))
  WITH CHECK (public.has_admin_permission('loans.manage'));

-- Jadwal ruang sekre yang sudah disetujui (tanpa data pribadi selain nama peminjam)
CREATE OR REPLACE FUNCTION public.room_schedule(p_from timestamptz, p_to timestamptz)
RETURNS TABLE (start_at timestamptz, end_at timestamptz, requester_name text, purpose text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.start_at, l.end_at, l.requester_name, l.purpose
  FROM public.loan_requests l
  WHERE public.is_member() AND l.kind = 'ruang' AND l.status = 'approved'
    AND l.end_at > p_from AND l.start_at < p_to
  ORDER BY l.start_at
  LIMIT 200;
$$;
REVOKE ALL ON FUNCTION public.room_schedule(timestamptz, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.room_schedule(timestamptz, timestamptz) TO authenticated;

-- ---------------------------------------------------------------------------
-- Dokumen anggota (Surat Edaran peminjaman). Publik-baca karena isinya edaran umum.
INSERT INTO storage.buckets (id, name, public) VALUES ('member-docs', 'member-docs', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS member_docs_write ON storage.objects;
CREATE POLICY member_docs_write ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'member-docs' AND public.has_admin_permission('loans.manage'));
DROP POLICY IF EXISTS member_docs_update ON storage.objects;
CREATE POLICY member_docs_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'member-docs' AND public.has_admin_permission('loans.manage'));
DROP POLICY IF EXISTS member_docs_delete ON storage.objects;
CREATE POLICY member_docs_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'member-docs' AND public.has_admin_permission('loans.manage'));

-- recorded_by terisi otomatis dari admin yang login (kebijakan insert mewajibkan sama)
ALTER TABLE public.member_dues ALTER COLUMN recorded_by SET DEFAULT public.current_admin_id();
