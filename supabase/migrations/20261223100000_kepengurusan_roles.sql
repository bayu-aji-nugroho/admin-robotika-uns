-- Role kepengurusan setelah OPREC: ketua tim, ketua & anggota divisi non-teknis.
-- Role "Anggota Divisi …" ditandai boleh diberikan (is_assignable) agar ketua bisa menambah anggotanya lewat menu Role.
INSERT INTO public.admin_roles (name, description, permissions, is_assignable)
SELECT v.name, v.description, v.permissions, v.is_assignable
FROM (VALUES
  ('Ketua Tim', 'Ketua tim teknis (Cakrawala / Werkudara): kelola acara & presensi, nilai, pengumuman, dan menambah anggota pengurus (role terbatas).',
    ARRAY['applicants.view','events.manage','grades.manage','announcements.send','roles.assign_limited'], false),
  ('Ketua Divisi Bendahara', 'Kelola uang kas anggota dan menambah anggota pengurus (role terbatas).',
    ARRAY['applicants.view','kas.manage','roles.assign_limited'], false),
  ('Anggota Divisi Bendahara', 'Mencatat pembayaran uang kas anggota.',
    ARRAY['applicants.view','kas.manage'], true),
  ('Ketua Divisi Humas', 'Kirim pengumuman, kelola acara, dan menambah anggota pengurus (role terbatas).',
    ARRAY['applicants.view','announcements.send','events.manage','roles.assign_limited'], false),
  ('Anggota Divisi Humas', 'Mengirim pengumuman ke anggota.',
    ARRAY['applicants.view','announcements.send'], true),
  ('Ketua Divisi Media', 'Kirim pengumuman (publikasi) dan menambah anggota pengurus (role terbatas).',
    ARRAY['applicants.view','announcements.send','roles.assign_limited'], false),
  ('Anggota Divisi Media', 'Melihat data anggota untuk kebutuhan publikasi (hanya lihat).',
    ARRAY['viewer.readonly'], true),
  ('Ketua Divisi Administrasi', 'Kelola peminjaman ruang/barang & SE, acara & presensi, pengumuman, dan menambah anggota pengurus (role terbatas).',
    ARRAY['applicants.view','loans.manage','events.manage','announcements.send','roles.assign_limited'], false),
  ('Anggota Divisi Administrasi', 'Konfirmasi peminjaman ruang/barang dan memindai presensi acara.',
    ARRAY['applicants.view','loans.manage','events.manage'], true),
  ('Ketua Divisi Pengembangan Organisasi', 'Kaderisasi & evaluasi anggota: kelola acara & presensi, nilai, pengumuman, dan menambah anggota pengurus (role terbatas).',
    ARRAY['applicants.view','events.manage','grades.manage','announcements.send','roles.assign_limited'], false),
  ('Anggota Divisi Pengembangan Organisasi', 'Membantu kaderisasi: kelola acara & presensi serta mengisi nilai anggota.',
    ARRAY['applicants.view','events.manage','grades.manage'], true)
) AS v(name, description, permissions, is_assignable)
WHERE NOT EXISTS (SELECT 1 FROM public.admin_roles r WHERE lower(r.name) = lower(v.name));

-- Semua kadiv boleh membuat acara (presensi) dan meng-ACC peminjaman ruang/barang
UPDATE public.admin_roles r
   SET permissions = (SELECT array_agg(DISTINCT p ORDER BY p) FROM unnest(r.permissions || ARRAY['events.manage','loans.manage']) p),
       updated_at = timezone('utc'::text, now())
 WHERE r.name LIKE 'Ketua Divisi %';
