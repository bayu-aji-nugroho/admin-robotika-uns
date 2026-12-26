-- Menu sidebar yang disembunyikan superadmin untuk semua admin (disimpan sebagai href menu).
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS hidden_menus text[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.set_hidden_menus(p_menus text[])
RETURNS text[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_menus text[] := coalesce(p_menus, '{}');
  v_result text[];
BEGIN
  IF NOT public.is_admin_superuser() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya superadmin yang bisa mengatur menu.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_menus) m WHERE m !~ '^/dashboard(/[a-z0-9-]+)*$') THEN
    RAISE EXCEPTION 'Menu tidak valid.';
  END IF;

  UPDATE public.admin_settings
  SET hidden_menus = ARRAY(SELECT DISTINCT unnest(v_menus))
  WHERE id = 1
  RETURNING hidden_menus INTO v_result;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.set_hidden_menus(text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_hidden_menus(text[]) TO authenticated;
