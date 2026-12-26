"use client";

import React, { useState } from "react";
import { EyeOff } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { GENERAL_MENU, OPREC_MENU } from "@/components/organisms/DashboardSidebar";

// Sama dengan section di sidebar (Role & Guide tidak bisa disembunyikan)
const SECTIONS = [
  { title: "general", menus: GENERAL_MENU },
  { title: "oprec", menus: OPREC_MENU },
];

/** Superadmin: sembunyikan menu sidebar untuk semua admin (mis. menu OPREC di luar masa pendaftaran). */
export function MenuVisibilityManager({ initialHidden }: { initialHidden: string[] }) {
  const [hidden, setHidden] = useState<string[]>(initialHidden);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: string[]) => {
    const prev = hidden;
    setHidden(next);
    setSaving(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("set_hidden_menus", { p_menus: next });
    setSaving(false);
    if (rpcError) {
      setHidden(prev);
      setError(rpcError.message);
    }
  };

  return (
    <section className="bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-zinc-800 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex items-start gap-2">
        <EyeOff className="w-4 h-4 text-[#B22234] dark:text-rose-400 mt-0.5 shrink-0" />
        <div>
          <h2 className="text-sm sm:text-base font-bold text-[#18181b] dark:text-zinc-100">Sembunyikan Kategori Menu</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Kategori yang dicentang disembunyikan dari sidebar semua admin. Halamannya tetap bisa dibuka lewat URL.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {SECTIONS.map(({ title, menus }) => {
          const hrefs = menus.map((m) => m.href);
          const isHidden = hrefs.every((h) => hidden.includes(h));
          return (
            <label
              key={title}
              className={`flex items-start gap-2 p-3 rounded-lg border text-xs cursor-pointer ${
                isHidden ? "border-[#B22234] bg-[#B22234]/5" : "border-zinc-200 dark:border-zinc-800"
              }`}
            >
              <input
                type="checkbox"
                checked={isHidden}
                disabled={saving}
                onChange={(e) =>
                  save(e.target.checked ? [...new Set([...hidden, ...hrefs])] : hidden.filter((h) => !hrefs.includes(h)))
                }
                className="w-4 h-4 mt-0.5 accent-[#B22234]"
              />
              <span>
                <span className="block font-mono font-semibold text-zinc-900 dark:text-zinc-100"># {title}</span>
                <span className="block text-[11px] text-zinc-500">{menus.map((m) => m.label).join(", ")}</span>
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
