-- Akses fitur anggota dicatat per divisi (role_division), mis. "Bendahara".
DROP FUNCTION IF EXISTS public.grant_member_access(text, text, text[]);

CREATE OR REPLACE FUNCTION public.grant_member_access(p_email text, p_full_name text, p_permissions text[], p_division text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := public.current_admin_id();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
  v_div text := nullif(btrim(coalesce(p_division, '')), '');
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
  IF v_div IS NOT NULL AND char_length(v_div) > 60 THEN
    RAISE EXCEPTION 'Nama divisi terlalu panjang.';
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
           full_name = coalesce(v_name, full_name),
           role_division = coalesce(v_div, role_division)
     WHERE id = v_target.id
     RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.admin_whitelist (email, full_name, role_oprec, role_division, is_active, custom_permissions, granted_by)
    VALUES (v_email, v_name, 'Akses Fitur', coalesce(v_div, 'anggota'), true, v_perms, v_me)
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object('id', v_row.id, 'email', v_row.email, 'full_name', v_row.full_name,
    'custom_permissions', v_row.custom_permissions, 'role_id', v_row.role_id, 'role_division', v_row.role_division);
END;
$$;
REVOKE ALL ON FUNCTION public.grant_member_access(text, text, text[], text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.grant_member_access(text, text, text[], text) TO authenticated;
