-- Kadiv / katim (pemegang roles.assign_limited) boleh memberi akses web admin ke orang lain
-- dengan memilih fitur satu per satu, terbatas pada fitur yang ia miliki sendiri.
-- Fitur sensitif (pengaturan OPREC, menilai/menghapus pendaftar, kelola role) tidak bisa diberikan.

ALTER TABLE public.admin_whitelist
  ADD COLUMN IF NOT EXISTS custom_permissions text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS granted_by uuid REFERENCES public.admin_whitelist(id) ON DELETE SET NULL;

ALTER TABLE public.admin_whitelist DROP CONSTRAINT IF EXISTS admin_whitelist_custom_permissions_known;
ALTER TABLE public.admin_whitelist ADD CONSTRAINT admin_whitelist_custom_permissions_known CHECK (
  custom_permissions <@ ARRAY['applicants.view', 'events.manage', 'grades.manage', 'announcements.send', 'kas.manage', 'loans.manage']::text[]
);

-- Hak efektif = role + fitur tambahan per orang
CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_whitelist aw
    LEFT JOIN public.admin_roles r ON r.id = aw.role_id
    WHERE lower(aw.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      AND aw.is_active = true
      AND (
        aw.is_superadmin = true
        OR p_permission = ANY (coalesce(r.permissions, '{}'))
        OR p_permission = ANY (aw.custom_permissions)
        -- Viewer: akses baca saja
        OR (p_permission = 'applicants.view' AND 'viewer.readonly' = ANY (coalesce(r.permissions, '{}')))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_id_has_permission(p_admin uuid, p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_whitelist aw
    LEFT JOIN public.admin_roles r ON r.id = aw.role_id
    WHERE aw.id = p_admin AND aw.is_active = true
      AND (
        aw.is_superadmin = true
        OR p_permission = ANY (coalesce(r.permissions, '{}'))
        OR p_permission = ANY (aw.custom_permissions)
        OR (p_permission = 'applicants.view' AND 'viewer.readonly' = ANY (coalesce(r.permissions, '{}')))
      )
  );
$$;

-- Beri / ubah akses fitur seseorang
CREATE OR REPLACE FUNCTION public.grant_member_access(p_email text, p_full_name text, p_permissions text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := public.current_admin_id();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
  v_perms text[];
  v_perm text;
  v_target record;
  v_row public.admin_whitelist%ROWTYPE;
BEGIN
  IF v_me IS NULL OR NOT public.has_admin_permission('roles.assign_limited') THEN
    RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki hak memberi akses admin.';
  END IF;
  IF v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN
    RAISE EXCEPTION 'Format email tidak valid.';
  END IF;
  SELECT coalesce(array_agg(DISTINCT p ORDER BY p), '{}') INTO v_perms FROM unnest(coalesce(p_permissions, '{}')) p;
  IF cardinality(v_perms) = 0 THEN
    RAISE EXCEPTION 'Pilih minimal satu fitur.';
  END IF;
  FOREACH v_perm IN ARRAY v_perms LOOP
    IF NOT v_perm = ANY (ARRAY['applicants.view', 'events.manage', 'grades.manage', 'announcements.send', 'kas.manage', 'loans.manage']) THEN
      RAISE EXCEPTION 'Fitur "%" tidak boleh diberikan dari menu ini.', v_perm;
    END IF;
    IF NOT public.has_admin_permission(v_perm) THEN
      RAISE EXCEPTION 'Anda hanya bisa memberikan fitur yang Anda miliki sendiri ("%").', v_perm;
    END IF;
  END LOOP;

  SELECT w.id, w.is_superadmin, w.role_id, w.granted_by, coalesce(r.is_assignable, false) AS role_assignable INTO v_target
  FROM public.admin_whitelist w LEFT JOIN public.admin_roles r ON r.id = w.role_id
  WHERE lower(w.email) = v_email;

  IF FOUND THEN
    IF v_target.id = v_me THEN
      RAISE EXCEPTION 'Anda tidak dapat mengubah akses akun sendiri.';
    END IF;
    IF v_target.is_superadmin THEN
      RAISE EXCEPTION 'Akun ini superadmin dan tidak bisa diubah.';
    END IF;
    IF v_target.role_id IS NOT NULL AND NOT v_target.role_assignable THEN
      RAISE EXCEPTION 'Akun ini sudah memiliki role pengurus yang hanya bisa diubah superadmin.';
    END IF;
    IF v_target.granted_by IS NOT NULL AND v_target.granted_by <> v_me AND NOT public.is_admin_superuser() THEN
      RAISE EXCEPTION 'Akses akun ini diberikan oleh pengurus lain.';
    END IF;
    UPDATE public.admin_whitelist
       SET custom_permissions = v_perms, granted_by = v_me, is_active = true,
           full_name = coalesce(v_name, full_name)
     WHERE id = v_target.id
     RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.admin_whitelist (email, full_name, role_oprec, role_division, is_active, custom_permissions, granted_by)
    VALUES (v_email, v_name, 'Akses Fitur', 'anggota', true, v_perms, v_me)
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object('id', v_row.id, 'email', v_row.email, 'full_name', v_row.full_name,
    'custom_permissions', v_row.custom_permissions, 'role_id', v_row.role_id);
END;
$$;

-- Cabut akses fitur yang pernah diberikan
CREATE OR REPLACE FUNCTION public.revoke_member_access(p_member_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := public.current_admin_id();
  v_target record;
BEGIN
  IF v_me IS NULL OR NOT public.has_admin_permission('roles.assign_limited') THEN
    RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki hak mencabut akses admin.';
  END IF;
  SELECT id, role_id, granted_by, is_superadmin INTO v_target FROM public.admin_whitelist WHERE id = p_member_id;
  IF NOT FOUND OR v_target.is_superadmin THEN
    RAISE EXCEPTION 'Akun tidak ditemukan atau tidak bisa dicabut.';
  END IF;
  IF v_target.granted_by IS DISTINCT FROM v_me AND NOT public.is_admin_superuser() THEN
    RAISE EXCEPTION 'Anda hanya bisa mencabut akses yang Anda berikan sendiri.';
  END IF;
  IF v_target.role_id IS NULL THEN
    DELETE FROM public.admin_whitelist WHERE id = p_member_id;
  ELSE
    UPDATE public.admin_whitelist SET custom_permissions = '{}', granted_by = NULL WHERE id = p_member_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_member_access(text, text, text[]), public.revoke_member_access(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.grant_member_access(text, text, text[]), public.revoke_member_access(uuid) TO authenticated;
