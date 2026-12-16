"use client";

import React, { useState } from "react";
import { Check, FileText, Loader2, Package, Upload, X } from "lucide-react";
import { createClient } from "@/utils/supabase/client";

type LoanStatus = "pending" | "approved" | "rejected";

interface Loan {
  id: string;
  requester_name: string;
  kind: "ruang" | "barang";
  item: string | null;
  start_at: string;
  end_at: string;
  purpose: string;
  status: LoanStatus;
  admin_note: string | null;
  created_at: string;
}

interface LoansPageProps {
  loans: Loan[];
  seUrl: string | null;
  canManage: boolean;
}

const STATUS_META: Record<LoanStatus, { label: string; className: string }> = {
  pending: { label: "Menunggu", className: "bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300" },
  approved: { label: "Disetujui", className: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300" },
  rejected: { label: "Ditolak", className: "bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300" },
};

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const overlaps = (a: Loan, b: Loan) => a.start_at < b.end_at && b.start_at < a.end_at;

const MAX_SE_BYTES = 10 * 1024 * 1024;

/** Konfirmasi pengajuan peminjaman ruang sekre / barang + unggah Surat Edaran. */
export function LoansPage({ loans: initial, seUrl: initialSeUrl, canManage }: LoansPageProps) {
  const [loans, setLoans] = useState(initial);
  const [filter, setFilter] = useState<LoanStatus | "all">("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seUrl, setSeUrl] = useState(initialSeUrl);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shown = loans.filter((l) => filter === "all" || l.status === filter);
  const approvedRooms = loans.filter((l) => l.kind === "ruang" && l.status === "approved");

  const decide = async (loan: Loan, status: "approved" | "rejected") => {
    const clash = status === "approved" && loan.kind === "ruang" && approvedRooms.find((r) => r.id !== loan.id && overlaps(r, loan));
    if (clash && !window.confirm(`Bentrok dengan peminjaman ruang ${clash.requester_name} (${fmt(clash.start_at)} – ${fmt(clash.end_at)}). Tetap setujui?`)) return;
    const note = window.prompt(
      status === "approved" ? "Catatan untuk peminjam (opsional):" : "Alasan penolakan (opsional):",
      loan.admin_note || ""
    );
    if (note === null) return;
    setBusyId(loan.id);
    setError(null);
    const patch = { status, admin_note: note.trim().slice(0, 500) || null, decided_at: new Date().toISOString() };
    const supabase = createClient();
    const { data: adminId } = await supabase.rpc("current_admin_id");
    const { error: err } = await supabase.from("loan_requests").update({ ...patch, decided_by: adminId ?? null }).eq("id", loan.id);
    setBusyId(null);
    if (err) return setError(err.message);
    setLoans((prev) => prev.map((l) => (l.id === loan.id ? { ...l, ...patch } : l)));
  };

  const uploadSe = async (file: File) => {
    if (file.type !== "application/pdf") return setError("Surat Edaran harus berupa file PDF.");
    if (file.size > MAX_SE_BYTES) return setError("Ukuran file maksimal 10 MB.");
    setUploading(true);
    setError(null);
    const supabase = createClient();
    const path = `surat-edaran-peminjaman-${Date.now()}.pdf`;
    const { error: upErr } = await supabase.storage.from("member-docs").upload(path, file, { contentType: "application/pdf" });
    if (upErr) {
      setUploading(false);
      return setError(upErr.message);
    }
    const { error: rpcErr } = await supabase.rpc("set_loan_se_path", { p_path: path });
    setUploading(false);
    if (rpcErr) return setError(rpcErr.message);
    setSeUrl(supabase.storage.from("member-docs").getPublicUrl(path).data.publicUrl);
  };

  return (
    <div className="flex-1 bg-[#F9F9F8] dark:bg-[#09090b] min-h-screen py-6 px-4 sm:px-8 transition-colors">
      <div className="max-w-5xl mx-auto space-y-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Package className="w-5 h-5 text-[#B22234] dark:text-rose-400" />
            Peminjaman Ruang & Barang
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Pengajuan dari anggota di website. Peminjaman ruang yang disetujui tampil di jadwal ruang sekre.
          </p>
        </div>

        <section className="flex flex-wrap items-center gap-3 bg-white dark:bg-[#121215] border border-zinc-200/90 dark:border-zinc-800/80 rounded-xl p-4">
          <FileText className="w-5 h-5 text-[#B22234] dark:text-rose-400" />
          <div className="flex-1 min-w-48">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Surat Edaran (SE) Peminjaman</p>
            {seUrl ? (
              <a href={seUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#B22234] dark:text-rose-400 hover:underline">
                Lihat SE saat ini
              </a>
            ) : (
              <p className="text-xs text-zinc-500">Belum ada SE. Anggota melihat pesan &quot;SE belum diunggah&quot;.</p>
            )}
          </div>
          {canManage && (
            <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#B22234] text-white hover:bg-[#8B0000] cursor-pointer has-[:disabled]:opacity-60">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {seUrl ? "Ganti SE (PDF)" : "Unggah SE (PDF)"}
              <input
                type="file"
                accept="application/pdf"
                disabled={uploading}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void uploadSe(f);
                }}
              />
            </label>
          )}
        </section>

        <div role="tablist" aria-label="Status pengajuan" className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
          {(["pending", "approved", "rejected", "all"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={filter === s}
              onClick={() => setFilter(s)}
              className={`px-4 py-2 -mb-px border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer ${
                filter === s
                  ? "border-[#B22234] text-[#B22234] dark:border-rose-400 dark:text-rose-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {s === "all" ? "Semua" : STATUS_META[s].label}
              <span className="ml-1.5 text-[11px] font-mono text-zinc-400">
                {s === "all" ? loans.length : loans.filter((l) => l.status === s).length}
              </span>
            </button>
          ))}
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
        {!canManage && (
          <p className="text-xs text-amber-700 dark:text-amber-400">Mode lihat: role Anda tidak memiliki hak kelola peminjaman.</p>
        )}

        {shown.length === 0 ? (
          <div className="py-12 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500 dark:text-zinc-400">
            Tidak ada pengajuan.
          </div>
        ) : (
          <ul className="space-y-2">
            {shown.map((l) => (
              <li key={l.id} className="bg-white dark:bg-[#121215] border border-zinc-200/90 dark:border-zinc-800/80 rounded-xl p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {l.kind === "ruang" ? "Ruang Sekre" : `Barang: ${l.item}`}
                    </p>
                    <p className="text-zinc-700 dark:text-zinc-300">
                      <span className="text-zinc-500">Peminjam:</span> <span className="font-semibold">{l.requester_name}</span>
                    </p>
                    <p className="text-[11px] text-zinc-400">Diajukan {fmt(l.created_at)}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded font-semibold ${STATUS_META[l.status].className}`}>{STATUS_META[l.status].label}</span>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800">
                  <div>
                    <dt className="text-[11px] text-zinc-500">Waktu mulai</dt>
                    <dd className="font-semibold text-zinc-900 dark:text-zinc-100">{fmt(l.start_at)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-zinc-500">Hingga (selesai)</dt>
                    <dd className="font-semibold text-zinc-900 dark:text-zinc-100">{fmt(l.end_at)}</dd>
                  </div>
                </dl>
                <p className="text-zinc-600 dark:text-zinc-400 whitespace-pre-line">{l.purpose}</p>
                {l.admin_note && <p className="text-zinc-500 italic">Catatan: {l.admin_note}</p>}
                {canManage && (
                  <div className="flex gap-2 pt-1">
                    {busyId === l.id ? (
                      <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />
                    ) : (
                      <>
                        {l.status !== "approved" && (
                          <button
                            type="button"
                            onClick={() => decide(l, "approved")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Setujui
                          </button>
                        )}
                        {l.status !== "rejected" && (
                          <button
                            type="button"
                            onClick={() => decide(l, "rejected")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-semibold border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" /> Tolak
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
