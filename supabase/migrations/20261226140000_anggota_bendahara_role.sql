-- Role anggota untuk divisi Bendahara (divisi lain sudah punya). Anggota tetap ditambahkan manual.
INSERT INTO public.admin_roles (name, description, permissions, is_assignable)
SELECT 'Anggota Divisi Bendahara', 'Membantu mencatat uang kas anggota.', ARRAY['applicants.view', 'kas.manage'], true
WHERE NOT EXISTS (SELECT 1 FROM public.admin_roles WHERE name = 'Anggota Divisi Bendahara');
