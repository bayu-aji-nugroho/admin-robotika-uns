"use client";

import React, { useState } from "react";
import { Loader2, Save, Wallet } from "lucide-react";
import { createClient } from "@/utils/supabase/client";

interface Member {
  id: string;
  full_name: string | null;
  nim: string | null;
  accepted_division_name: string | null;
}

interface DuesPageProps {
  members: Member[];
  amount: number;
  /** YYYY-MM-01 */
  startMonth: string | null;
  /** `${applicantId}:${period}` */
  paid: string[];
  canManage: boolean;
}

/** Bulan dari awal kas sampai bulan ini (WIB), "YYYY-MM-01" — sama dengan website anggota */
function monthsBetween(start: string, now = new Date()): string[] {
  const [sy, sm] = start.split("-").map(Number);
  const [ny, nm] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" })
    .format(now)
    .split("-")
    .map(Number);
  const out: string[] = [];
  for (let y = sy, m = sm; y < ny || (y === ny && m <= nm); m === 12 ? (y++, (m = 1)) : m++) {
    out.push(`${y}-${String(m).padStart(2, "0")}-01`);
  }
  return out;
}

const monthLabel = (period: string) =>
  new Date(`${period}T00:00:00+07:00`).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", month: "short", year: "2-digit" });
const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

/** Pencatatan uang kas anggota: centang = sudah bayar bulan itu. */
export function DuesPage({ members, amount: initialAmount, startMonth: initialStart, paid: initialPaid, canManage }: DuesPageProps) {
  const [amount, setAmount] = useState(String(initialAmount));
  const [start, setStart] = useState(initialStart ? initialStart.slice(0, 7) : "");
  const [saved, setSaved] = useState({ amount: initialAmount, start: initialStart });
  const [paid, setPaid] = useState(() => new Set(initialPaid));
  const [busy, setBusy] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const months = saved.start ? monthsBetween(saved.start) : [];
  const q = query.trim().toLowerCase();
  const shown = members.filter(
    (m) => !q || (m.full_name || "").toLowerCase().includes(q) || (m.nim || "").toLowerCase().includes(q)
  );

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 0) return setError("Nominal kas harus angka bulat ≥ 0.");
    if (!/^\d{4}-\d{2}$/.test(start)) return setError("Pilih bulan awal kas.");
    setSavingSettings(true);
    setError(null);
    const { error: err } = await createClient().rpc("set_dues_settings", { p_amount: value, p_start_month: `${start}-01` });
    setSavingSettings(false);
    if (err) return setError(err.message);
    setSaved({ amount: value, start: `${start}-01` });
  };

  const toggle = async (applicantId: string, period: string) => {
    const key = `${applicantId}:${period}`;
    const wasPaid = paid.has(key);
    setBusy(key);
    setError(null);
    const supabase = createClient();
    const { error: err } = wasPaid
      ? await supabase.from("member_dues").delete().eq("applicant_id", applicantId).eq("period", period)
      : await supabase.from("member_dues").insert({ applicant_id: applicantId, period });
    setBusy(null);
    if (err) return setError(err.message);
    setPaid((prev) => {
      const next = new Set(prev);
      if (wasPaid) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="flex-1 bg-[#F9F9F8] dark:bg-[#09090b] min-h-screen py-6 px-4 sm:px-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#B22234] dark:text-rose-400" />
            Uang Kas Anggota
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Centang bulan yang sudah dibayar. Anggota melihat status kasnya sendiri di dashboard website.
          </p>
        </div>

        <form onSubmit={saveSettings} className="flex flex-wrap items-end gap-3 bg-white dark:bg-[#121215] border border-zinc-200/90 dark:border-zinc-800/80 rounded-xl p-4">
          <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 space-y-1">
            <span className="block">Nominal per bulan (Rp)</span>
            <input
              type="number"
              min={0}
              step={1000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={!canManage}
              className="w-40 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
            />
          </label>
          <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 space-y-1">
            <span className="block">Bulan awal kas</span>
            <input
              type="month"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              disabled={!canManage}
              className="px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
            />
          </label>
          {canManage && (
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#B22234] text-white hover:bg-[#8B0000] disabled:opacity-60 cursor-pointer"
            >
              {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Simpan Pengaturan
            </button>
          )}
          {!canManage && (
            <p className="text-xs text-amber-700 dark:text-amber-400">Mode lihat: role Anda tidak memiliki hak kelola uang kas.</p>
          )}
        </form>

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        {!saved.start ? (
          <div className="py-12 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500 dark:text-zinc-400">
            Atur nominal dan bulan awal kas terlebih dahulu.
          </div>
        ) : (
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau NIM"
              aria-label="Cari anggota"
              className="w-full max-w-sm px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs sm:text-sm text-zinc-900 dark:text-zinc-100"
            />
            <div className="bg-white dark:bg-[#121215] border border-zinc-200/90 dark:border-zinc-800/80 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-zinc-50/90 dark:bg-zinc-900/90 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                  <tr>
                    <th className="py-2.5 px-3 min-w-52 sticky left-0 bg-zinc-50 dark:bg-zinc-900 z-10">Anggota</th>
                    {months.map((p) => (
                      <th key={p} className="py-2.5 px-2 text-center font-semibold whitespace-nowrap">
                        {monthLabel(p)}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Tunggakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/60">
                  {shown.map((m) => {
                    const unpaid = months.filter((p) => !paid.has(`${m.id}:${p}`)).length;
                    return (
                      <tr key={m.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30">
                        <td className="py-2 px-3 sticky left-0 bg-white dark:bg-[#121215] z-10">
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">{m.full_name || "-"}</p>
                          <p className="text-[11px] text-zinc-500">
                            <span className="font-mono">{m.nim || "-"}</span> · {m.accepted_division_name || "-"}
                          </p>
                        </td>
                        {months.map((p) => {
                          const key = `${m.id}:${p}`;
                          return (
                            <td key={p} className="py-2 px-2 text-center">
                              {busy === key ? (
                                <Loader2 className="w-4 h-4 animate-spin text-zinc-400 inline" />
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={paid.has(key)}
                                  onChange={() => toggle(m.id, p)}
                                  disabled={!canManage || busy !== null}
                                  aria-label={`Kas ${monthLabel(p)} ${m.full_name || ""}`}
                                  className="w-4 h-4 accent-[#B22234] cursor-pointer disabled:cursor-default"
                                />
                              )}
                            </td>
                          );
                        })}
                        <td
                          className={`py-2 px-3 text-right font-mono font-semibold tabular-nums ${
                            unpaid ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {unpaid ? rupiah(unpaid * saved.amount) : "Lunas"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
