"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Award, FileDown, Loader2, UserPlus, X } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { downloadFromApi } from "@/utils/downloadFile";

interface DivisionItem {
  id: string;
  name: string;
  category: string;
}

interface Member {
  id: string;
  full_name: string | null;
  nim: string | null;
  prodi: string | null;
  angkatan: string | number | null;
  primary_division_id: string | null;
  secondary_division_id: string | null;
  accepted_division_id: string | null;
  assessment_status: string | null;
}

interface AcceptedMembersPageProps {
  members: Member[];
  divisions: DivisionItem[];
  canAssess: boolean;
  error: string | null;
}

const NON_TECH = "Non-Teknis";

/** "Cakrawala - Pemrograman" -> tim "Cakrawala"; divisi non-teknis masuk satu kelompok. */
const teamOf = (d: DivisionItem) => (d.category === "teknis" ? d.name.split(" - ")[0].trim() : NON_TECH);
const subOf = (d: DivisionItem) => (d.category === "teknis" ? d.name.split(" - ").slice(1).join(" - ").trim() || d.name : d.name);

const isAccepted = (m: Pick<Member, "assessment_status" | "accepted_division_id">, divId?: string) =>
  m.assessment_status === "diterima" && (divId === undefined || m.accepted_division_id === divId);

const choiceLabel = (m: Member, divId: string) =>
  m.primary_division_id === divId ? "Pilihan 1" : m.secondary_division_id === divId ? "Pilihan 2" : "Di luar pilihan";

/** Input nama dengan saran otomatis (nama/NIM) dari data pendaftar. */
function NameInput({
  members,
  div,
  busy,
  onPick,
}: {
  members: Member[];
  div: DivisionItem;
  busy: boolean;
  onPick: (m: Member) => Promise<boolean>;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const q = query.trim().toLowerCase();
  // Pendaftar yang memilih divisi ini tampil lebih dulu
  const suggestions =
    q.length < 2
      ? []
      : members
          .filter((m) => !isAccepted(m, div.id) && ((m.full_name || "").toLowerCase().includes(q) || (m.nim || "").toLowerCase().includes(q)))
          .sort(
            (a, b) =>
              Number(choiceLabel(a, div.id) === "Di luar pilihan") - Number(choiceLabel(b, div.id) === "Di luar pilihan") ||
              (a.full_name || "").localeCompare(b.full_name || "", "id", { sensitivity: "base" })
          )
          .slice(0, 8);

  const pick = async (m?: Member) => {
    if (!m || busy) return;
    if (await onPick(m)) setQuery("");
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2 px-3 py-2 bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 rounded-md focus-within:border-[#B22234] focus-within:ring-1 focus-within:ring-[#B22234]">
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400 shrink-0" /> : <UserPlus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
        <input
          type="text"
          value={query}
          disabled={busy}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, suggestions.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              void pick(suggestions[active]);
            } else if (e.key === "Escape") setQuery("");
          }}
          placeholder={busy ? "Mengecek..." : `Ketik nama atau NIM untuk diterima di ${div.name}`}
          aria-label={`Tambah anggota diterima ${div.name}`}
          role="combobox"
          aria-controls={`saran-${div.id}`}
          aria-expanded={q.length >= 2 && !busy}
          aria-autocomplete="list"
          className="flex-1 min-w-0 bg-transparent text-xs text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-hidden"
        />
      </div>
      {q.length >= 2 && !busy && (
        <ul
          id={`saran-${div.id}`}
          role="listbox"
          className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg divide-y divide-zinc-100 dark:divide-zinc-800"
        >
          {suggestions.length === 0 ? (
            <li className="px-3 py-2 text-xs text-zinc-400">Nama tidak ditemukan di data pendaftar.</li>
          ) : (
            suggestions.map((m, i) => (
              <li key={m.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(m)}
                  onMouseEnter={() => setActive(i)}
                  className={`w-full px-3 py-2 text-left text-xs cursor-pointer ${i === active ? "bg-zinc-100 dark:bg-zinc-800" : ""}`}
                >
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{m.full_name || "-"}</span>
                  <span className="ml-2 font-mono text-zinc-500">{m.nim || "-"}</span>
                  <span className="ml-2 text-[10px] font-semibold text-zinc-500">{choiceLabel(m, div.id)}</span>
                  {isAccepted(m) && (
                    <span className="ml-2 text-[10px] font-semibold text-amber-600 dark:text-amber-400">sudah masuk tim lain</span>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/** Penentuan calon anggota diterima: bagian buka-tutup per divisi, dikelompokkan per tim, input nama manual. */
export function AcceptedMembersPage({ members: initial, divisions, canAssess, error: initialError }: AcceptedMembersPageProps) {
  const [members, setMembers] = useState(initial);
  // Sub-tab divisi yang aktif per tim
  const [activeDiv, setActiveDiv] = useState<Record<string, string>>({});
  // id divisi yang sedang mengecek/menyimpan
  const [busyDiv, setBusyDiv] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState(initialError);
  const divById = new Map(divisions.map((d) => [d.id, d]));

  const teams = [...new Set(divisions.map(teamOf))].sort(
    (a, b) => Number(a === NON_TECH) - Number(b === NON_TECH) || a.localeCompare(b, "id")
  );
  const acceptedTotal = members.filter((m) => isAccepted(m)).length;
  const [exporting, setExporting] = useState(false);
  const exportDocx = async () => {
    setExporting(true);
    const err = await downloadFromApi("/api/export/accepted-docx", "Anggota_Diterima.docx");
    setExporting(false);
    if (err) setError(err);
  };
  const [activeTeam, setActiveTeam] = useState(teams[0] ?? "");
  const acceptedIn = (team: string) =>
    members.filter((m) => divisions.some((d) => teamOf(d) === team && isAccepted(m, d.id))).length;

  const save = async (m: Member, status: "diterima" | "pertimbangan", accepted_division_id: string | null) => {
    const { error: err } = await createClient()
      .from("assessments")
      .upsert(
        { applicant_id: m.id, status, accepted_division_id, updated_at: new Date().toISOString() },
        { onConflict: "applicant_id" }
      );
    if (err) {
      setError(err.message);
      return false;
    }
    setMembers((prev) => prev.map((x) => (x.id === m.id ? { ...x, assessment_status: status, accepted_division_id } : x)));
    return true;
  };

  const accept = async (m: Member, div: DivisionItem) => {
    setBusyDiv(div.id);
    setError(null);
    try {
      // Cek data terbaru dulu: bisa saja admin lain baru menerima orang ini di tim lain
      const { data: fresh, error: checkErr } = await createClient()
        .from("assessments")
        .select("status, accepted_division_id")
        .eq("applicant_id", m.id)
        .maybeSingle();
      if (checkErr) {
        setError(checkErr.message);
        return false;
      }
      const latest = { assessment_status: fresh?.status ?? null, accepted_division_id: fresh?.accepted_division_id ?? null };
      setMembers((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...latest } : x)));
      if (isAccepted(latest, div.id)) return true;

      const other = isAccepted(latest) ? divById.get(latest.accepted_division_id || "") : undefined;
      if (
        other &&
        !window.confirm(`${m.full_name || m.nim} sudah masuk tim ${teamOf(other)} (${other.name}).\n\nPindahkan ke ${div.name}?`)
      )
        return false;
      return await save(m, "diterima", div.id);
    } finally {
      setBusyDiv(null);
    }
  };

  const remove = async (m: Member, div: DivisionItem) => {
    if (!window.confirm(`Keluarkan ${m.full_name || m.nim} dari ${div.name}? Status kembali menjadi Pertimbangan.`)) return;
    setRemovingId(m.id);
    setError(null);
    await save(m, "pertimbangan", null);
    setRemovingId(null);
  };

  return (
    <div className="flex-1 bg-[#F9F9F8] dark:bg-[#09090b] min-h-screen py-6 px-4 sm:px-8 transition-colors">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Award className="w-5 h-5 text-[#B22234] dark:text-rose-400" />
            Anggota Diterima
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {acceptedTotal} dari {members.length} pendaftar diterima. Pilih tim dan divisi, lalu ketik nama yang diterima.
          </p>
        </div>
          <button
            type="button"
            onClick={exportDocx}
            disabled={exporting || acceptedTotal === 0}
            title="Unduh daftar anggota diterima (Nama, NIM, Fakultas, Jabatan) sebagai file Word"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-60 transition-colors cursor-pointer self-start sm:self-auto"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
            Ekspor DOCX
          </button>
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div role="tablist" aria-label="Tim" className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
          {teams.map((team) => (
            <button
              key={team}
              type="button"
              role="tab"
              aria-selected={team === activeTeam}
              onClick={() => setActiveTeam(team)}
              className={`px-4 py-2 -mb-px border-b-2 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                team === activeTeam
                  ? "border-[#B22234] text-[#B22234] dark:border-rose-400 dark:text-rose-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {team === NON_TECH ? team : `Tim ${team}`}
              <span className="ml-1.5 text-[11px] font-mono text-zinc-400">{acceptedIn(team)}</span>
            </button>
          ))}
        </div>

        {teams.filter((team) => team === activeTeam).map((team) => {
          const teamDivs = divisions.filter((d) => teamOf(d) === team);
          const teamAccepted = acceptedIn(team);
          const currentDiv = activeDiv[team] ?? teamDivs[0]?.id;
          return (
            <section
              key={team}
              className="bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-zinc-800 rounded-xl p-5 shadow-xs space-y-3"
            >
              <div role="tablist" aria-label={`Divisi ${team}`} className="flex flex-wrap gap-2 pb-3 border-b border-[#E4E4E7] dark:border-zinc-800">
                {teamDivs.map((div) => {
                  const selected = div.id === currentDiv;
                  return (
                    <button
                      key={div.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveDiv((p) => ({ ...p, [team]: div.id }))}
                      className={`px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                        selected
                          ? "bg-[#B22234] border-[#B22234] text-white"
                          : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-[#B22234]"
                      }`}
                    >
                      {subOf(div)}
                      <span className={`ml-1.5 font-mono text-[11px] ${selected ? "text-white/80" : "text-zinc-400"}`}>
                        {members.filter((m) => isAccepted(m, div.id)).length}
                      </span>
                    </button>
                  );
                })}
                <span className="ml-auto self-center text-xs px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                  {teamAccepted} diterima di tim ini
                </span>
              </div>

              {teamDivs.filter((div) => div.id === currentDiv).map((div) => {
                const list = members
                  .filter((m) => isAccepted(m, div.id))
                  .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "id", { sensitivity: "base" }));
                return (
                  <div key={div.id} role="tabpanel" className="space-y-2">
                    {list.length > 0 && (
                      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-950">
                        {list.map((m, idx) => (
                          <li key={m.id} className="p-3 flex items-center gap-3 text-xs">
                            <span className="w-5 text-center font-mono text-zinc-400">{idx + 1}</span>
                            <Link href={`/dashboard/pendaftar/${m.id}`} className="flex-1 min-w-0 group/link">
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100 group-hover/link:underline">{m.full_name || "-"}</span>
                              <span className="ml-2 font-mono text-zinc-500">{m.nim || "-"}</span>
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                                {choiceLabel(m, div.id)}
                              </span>
                              <span className="block text-[11px] text-zinc-500">
                                {m.prodi || "-"}
                                {m.angkatan && ` · ${m.angkatan}`}
                              </span>
                            </Link>
                            {canAssess && (
                              <button
                                type="button"
                                onClick={() => remove(m, div)}
                                disabled={removingId === m.id}
                                aria-label={`Keluarkan ${m.full_name || ""} dari ${div.name}`}
                                className="p-1 rounded text-zinc-400 hover:text-rose-600 cursor-pointer disabled:opacity-60"
                              >
                                {removingId === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {canAssess ? (
                      <NameInput members={members} div={div} busy={busyDiv === div.id} onPick={(m) => accept(m, div)} />
                    ) : (
                      list.length === 0 && (
                        <p className="px-3 py-4 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                          Belum ada yang diterima di divisi ini.
                        </p>
                      )
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
