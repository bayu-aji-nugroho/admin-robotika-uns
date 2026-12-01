"use client";

import React, { useState } from "react";
import { Eye } from "lucide-react";
import { ToggleSwitch } from "@/components/atoms/ToggleSwitch";
import { createClient } from "@/utils/supabase/client";

interface GradeTransparencyCardProps {
  initialVisible: boolean;
  canEdit?: boolean;
}

/** Saklar transparansi nilai: bila aktif, calon anggota melihat nilainya di dashboard website. */
export function GradeTransparencyCard({ initialVisible, canEdit = false }: GradeTransparencyCardProps) {
  const [visible, setVisible] = useState(initialVisible);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = async (next: boolean) => {
    if (!canEdit || saving) return;
    if (
      next &&
      !confirm(
        "Tampilkan nilai ke semua calon anggota sekarang? Pastikan semua nilai sudah diisi dan tidak ada revisi."
      )
    )
      return;
    setSaving(true);
    setError(null);
    const { error: err } = await createClient()
      .from("admin_settings")
      .update({ grades_visible: next, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (err) setError(err.message);
    else setVisible(next);
    setSaving(false);
  };

  return (
    <div className="bg-white dark:bg-[#121215] border border-zinc-200/90 dark:border-zinc-800/80 rounded-xl p-5 shadow-xs space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Eye className="w-4 h-4 text-[#B22234] dark:text-rose-400 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Transparansi Nilai</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Bila aktif, calon anggota melihat nilai tiap item penilaian divisi Pilihan 1 di dashboard website
              (catatan admin tidak ditampilkan). Aktifkan setelah semua nilai terisi dan tidak ada revisi.
            </p>
          </div>
        </div>
        <ToggleSwitch
          checked={visible}
          onChange={handleChange}
          disabled={!canEdit || saving}
          ariaLabel="Tampilkan nilai ke calon anggota"
        />
      </div>
      <p className={`text-xs font-semibold ${visible ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500"}`}>
        {saving ? "Menyimpan..." : visible ? "Nilai sedang ditampilkan ke calon anggota." : "Nilai disembunyikan."}
      </p>
      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          Gagal menyimpan: {error}
        </p>
      )}
    </div>
  );
}
