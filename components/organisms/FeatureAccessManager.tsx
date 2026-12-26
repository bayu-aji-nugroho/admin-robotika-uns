"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, KeyRound, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/atoms/Button";
import { ADMIN_PERMISSIONS, type AdminPermission } from "@/utils/permissions";
import { grantMemberAccessAction, revokeMemberAccessAction, type FeatureGrantItem } from "@/app/actions/roles";
import { DIVISION_FEATURES, DIVISION_NAMES } from "@/utils/divisionFeatures";

const inputClass =
  "w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:border-[#B22234] focus:ring-1 focus:ring-[#B22234] focus:outline-hidden";

const labelOf = (key: string) => ADMIN_PERMISSIONS.find((p) => p.key === key)?.label ?? key;

/**
 * Kadiv/katim memberi akses web admin ke anggotanya dengan mencentang fitur satu per satu.
 * Pilihan fitur = fitur bawaan divisi (utils/divisionFeatures) yang juga dimiliki pemberi (dibatasi juga oleh database).
 * Kadiv/katim memakai divisinya sendiri; superadmin memilih divisi.
 */
export function FeatureAccessManager({
  grantable,
  initialGrants,
  division,
}: {
  grantable: AdminPermission[];
  initialGrants: FeatureGrantItem[];
  /** Divisi tetap pemberi (kadiv/katim); kosong = superadmin memilih divisi */
  division?: string | null;
}) {
  const [grants, setGrants] = useState(initialGrants);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [picked, setPicked] = useState<AdminPermission[]>([]);
  const [selectedDivision, setSelectedDivision] = useState(division || DIVISION_NAMES[0]);
  // Divisi tanpa daftar fitur (mis. role lama) memakai semua fitur yang dimiliki pemberi
  const divisionFeatures = DIVISION_FEATURES[selectedDivision];
  const options = divisionFeatures ? grantable.filter((k) => divisionFeatures.includes(k)) : grantable;
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const toggle = (key: AdminPermission) =>
    setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (picked.length === 0) return setAlert({ type: "error", message: "Centang minimal satu fitur." });
    setBusy(true);
    setAlert(null);
    const res = await grantMemberAccessAction({
      email,
      fullName,
      permissions: picked.filter((k) => options.includes(k)),
      division: selectedDivision,
    });
    setBusy(false);
    if (!res.success || !res.data) {
      setAlert({ type: "error", message: res.error || "Gagal memberi akses." });
      return;
    }
    const g = res.data;
    setGrants((prev) => [...prev.filter((x) => x.id !== g.id), g]);
    setAlert({ type: "success", message: `Akses ${g.email} disimpan.` });
    setEmail("");
    setFullName("");
    setPicked([]);
  };

  const handleRevoke = async (g: FeatureGrantItem) => {
    setBusy(true);
    setAlert(null);
    const res = await revokeMemberAccessAction(g.id);
    setBusy(false);
    setConfirmId(null);
    if (!res.success) {
      setAlert({ type: "error", message: res.error || "Gagal mencabut akses." });
      return;
    }
    setGrants((prev) => prev.filter((x) => x.id !== g.id));
    setAlert({ type: "success", message: `Akses ${g.email} dicabut.` });
  };

  return (
    <section className="bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-zinc-800 rounded-xl p-5 shadow-xs space-y-5">
      <div className="flex items-start gap-3">
        <KeyRound className="w-5 h-5 text-[#B22234] dark:text-rose-400 shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm sm:text-base font-bold text-[#18181b] dark:text-zinc-100">Beri Akses Fitur ke Anggota</h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Tambahkan anggota divisi/tim agar bisa membuka web admin, lalu centang fitur yang boleh dipakai. Anda hanya
            bisa memberikan fitur yang Anda miliki sendiri.
          </p>
        </div>
      </div>

      {alert && (
        <p
          role={alert.type === "error" ? "alert" : "status"}
          className={`flex items-center gap-2 text-xs ${alert.type === "error" ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}`}
        >
          {alert.type === "error" ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {alert.message}
        </p>
      )}

      {grantable.length === 0 ? (
        <p className="text-xs text-zinc-500">Role Anda tidak memiliki fitur yang bisa diberikan.</p>
      ) : (
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span className="block">Email (SSO / Gmail)</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@student.uns.ac.id" className={inputClass} />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span className="block">Nama</span>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} placeholder="Nama anggota" className={inputClass} />
            </label>
          </div>
          {division ? (
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Divisi: <span className="font-semibold text-zinc-900 dark:text-zinc-100">{division}</span>
            </p>
          ) : (
            <label className="block space-y-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span className="block">Divisi</span>
              <select
                value={selectedDivision}
                onChange={(e) => {
                  setSelectedDivision(e.target.value);
                  setPicked([]);
                }}
                className={inputClass}
              >
                {DIVISION_NAMES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          )}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Fitur yang boleh diakses</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {options.length === 0 && (
                <p className="text-xs text-zinc-500">Belum ada fitur untuk divisi ini.</p>
              )}
              {options.map((key) => (
                <label
                  key={key}
                  className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs cursor-pointer ${
                    picked.includes(key)
                      ? "border-[#B22234] bg-[#B22234]/5"
                      : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300"
                  }`}
                >
                  <input type="checkbox" checked={picked.includes(key)} onChange={() => toggle(key)} className="mt-0.5 accent-[#B22234]" />
                  <span>
                    <span className="block font-semibold text-zinc-900 dark:text-zinc-100">{labelOf(key)}</span>
                    <span className="block text-[11px] text-zinc-500">{ADMIN_PERMISSIONS.find((p) => p.key === key)?.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button type="submit" disabled={busy}>
            {busy ? "Menyimpan..." : "Simpan Akses"}
          </Button>
        </form>
      )}

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">Akses yang sudah diberikan ({grants.length})</h3>
        {grants.length === 0 ? (
          <p className="text-xs text-zinc-500">Belum ada.</p>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg">
            {grants.map((g) => (
              <li key={g.id} className="p-3 flex flex-wrap items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {g.full_name || g.email}
                    {g.role_division && g.role_division !== "anggota" && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#B22234]/10 text-[10px] font-semibold text-[#B22234] dark:text-rose-400">
                        {g.role_division}
                      </span>
                    )}
                  </p>
                  <p className="text-zinc-500 break-all">{g.email}</p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    {g.custom_permissions.map((p) => (
                      <span key={p} className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                        {labelOf(p)}
                      </span>
                    ))}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(g.email);
                      setFullName(g.full_name || "");
                      if (!division && g.role_division && DIVISION_FEATURES[g.role_division]) setSelectedDivision(g.role_division);
                      setPicked(g.custom_permissions.filter((p) => grantable.includes(p)));
                    }}
                    aria-label={`Ubah akses ${g.email}`}
                    className="p-1.5 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {confirmId === g.id ? (
                    <>
                      <button type="button" disabled={busy} onClick={() => handleRevoke(g)} className="px-2 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer">
                        Cabut
                      </button>
                      <button type="button" onClick={() => setConfirmId(null)} className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 cursor-pointer">
                        Batal
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(g.id)}
                      aria-label={`Cabut akses ${g.email}`}
                      className="p-1.5 rounded text-zinc-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
