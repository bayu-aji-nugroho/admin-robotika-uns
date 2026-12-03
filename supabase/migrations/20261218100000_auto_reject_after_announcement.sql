-- Setelah pengumuman (3 Des 2026 12.00 WIB): yang masih pertimbangan / belum lengkap ditandai ditolak.
-- Status lama dicatat di assessment_auto_rejections agar bisa dikembalikan.
CREATE TABLE IF NOT EXISTS public.assessment_auto_rejections (
  applicant_id uuid PRIMARY KEY REFERENCES public.applicants(id) ON DELETE CASCADE,
  previous_status varchar(30),
  had_assessment boolean NOT NULL,
  rejected_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.assessment_auto_rejections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assessment_auto_rejections FROM anon, authenticated;

INSERT INTO public.assessment_auto_rejections (applicant_id, previous_status, had_assessment)
SELECT a.id, s.status, s.id IS NOT NULL
FROM public.applicants a
LEFT JOIN public.assessments s ON s.applicant_id = a.id
WHERE coalesce(s.status, 'pertimbangan') = 'pertimbangan'
ON CONFLICT (applicant_id) DO NOTHING;

INSERT INTO public.assessments (applicant_id, status, accepted_division_id, updated_at)
SELECT r.applicant_id, 'ditolak', NULL, now()
FROM public.assessment_auto_rejections r
ON CONFLICT (applicant_id) DO UPDATE
  SET status = 'ditolak', accepted_division_id = NULL, updated_at = now()
  WHERE public.assessments.status = 'pertimbangan';
