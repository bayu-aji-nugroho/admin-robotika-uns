-- Ketua Divisi & Ketua Tim: semua hak akses fitur (setara role admin + kas/peminjaman/pengumuman),
-- tetapi bukan superadmin (tidak bisa kelola semua role / pengaturan menu).
UPDATE public.admin_roles
   SET permissions = ARRAY[
         'applicants.view', 'applicants.assess', 'applicants.delete', 'oprec.settings',
         'interview.manage', 'interview.schedule', 'interview.sessions', 'announcements.send',
         'events.manage', 'grades.manage', 'kas.manage', 'loans.manage', 'roles.assign_limited'
       ],
       updated_at = now()
 WHERE name ~* '^Ketua (Divisi .+|Tim)$';

UPDATE public.admin_roles
   SET description = 'Akses penuh semua fitur admin (bukan superadmin) dan memberi akses ke anggota divisinya.'
 WHERE name ~* '^Ketua (Divisi .+|Tim)$';
