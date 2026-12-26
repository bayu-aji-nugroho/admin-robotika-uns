import type { AdminPermission } from "@/utils/permissions";

/**
 * Fitur yang bisa diberikan ke anggota per divisi kepengurusan (menu "Beri Akses Fitur ke Anggota").
 * Tambah fitur / divisi baru cukup di sini; tetap dibatasi fitur milik pemberi & daftar di grant_member_access.
 */
export const DIVISION_FEATURES: Record<string, AdminPermission[]> = {
  Administrasi: ["applicants.view", "loans.manage", "events.manage"],
  Bendahara: ["applicants.view", "kas.manage"],
  Humas: ["applicants.view", "announcements.send"],
  Media: ["applicants.view", "announcements.send"],
  "Pengembangan Organisasi": ["applicants.view", "events.manage", "grades.manage"],
  Tim: ["applicants.view", "events.manage", "grades.manage"],
};

export const DIVISION_NAMES = Object.keys(DIVISION_FEATURES);

/** "Ketua/Anggota Divisi X" → X, "Ketua Tim" → Tim, selain itu null */
export function divisionOfRole(name: string | null | undefined): string | null {
  if (!name) return null;
  const div = name.match(/^(?:Ketua|Anggota) Divisi (.+)$/i);
  if (div) return div[1];
  return /^Ketua Tim$/i.test(name) ? "Tim" : null;
}
