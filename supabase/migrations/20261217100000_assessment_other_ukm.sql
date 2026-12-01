-- Tanda dari admin: calon anggota juga ikut UKM lain (dicentang di daftar pendaftar)
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS joins_other_ukm boolean NOT NULL DEFAULT false;
