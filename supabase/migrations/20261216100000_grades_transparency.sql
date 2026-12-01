-- Transparansi nilai: bila diaktifkan di Pengaturan OPREC, calon anggota melihat nilai item
-- penilaian divisi Pilihan 1 miliknya di dashboard website (tanpa catatan internal admin).
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS grades_visible boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.get_my_grades()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_applicant uuid;
  v_division varchar;
BEGIN
  IF NOT coalesce((SELECT grades_visible FROM public.admin_settings WHERE id = 1), false) THEN
    RETURN NULL;
  END IF;
  SELECT id INTO v_applicant FROM public.applicants WHERE user_id = auth.uid() AND status = 'submitted';
  IF v_applicant IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT division_id INTO v_division FROM public.applicant_divisions
  WHERE applicant_id = v_applicant AND priority = 1 LIMIT 1;

  RETURN jsonb_build_object(
    'division', (SELECT name FROM public.divisions WHERE id = v_division),
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object('title', i.title, 'score', s.score) ORDER BY i.created_at)
      FROM public.assessment_items i
      LEFT JOIN public.assessment_scores s ON s.item_id = i.id AND s.applicant_id = v_applicant
      WHERE i.division_id = v_division
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_grades() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_grades() TO authenticated;
