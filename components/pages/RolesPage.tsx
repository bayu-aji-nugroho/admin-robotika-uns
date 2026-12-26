"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/atoms/Button";
import { RoleManager } from "@/components/organisms/RoleManager";
import { LimitedRoleManager } from "@/components/organisms/LimitedRoleManager";
import { FeatureAccessManager } from "@/components/organisms/FeatureAccessManager";
import type { AdminRoleItem, FeatureGrantItem, RoleMemberItem } from "@/app/actions/roles";
import type { AdminPermission } from "@/utils/permissions";

interface RolesPageProps {
  canManage: boolean;
  /** Admin dengan hak roles.assign_limited (bukan superadmin) */
  limited?: boolean;
  roles: AdminRoleItem[];
  members: RoleMemberItem[];
  currentEmail?: string;
  /** Fitur yang boleh diberikan pengguna ini & akses fitur yang sudah diberikan */
  grantable?: AdminPermission[];
  grants?: FeatureGrantItem[];
  /** Kadiv/katim: divisinya sendiri (fitur yang bisa diberikan mengikuti divisi) */
  division?: string | null;
}

/** Superadmin: "Beri Akses Fitur" sebagai tombol di header Role, isinya di pop-up */
function FeatureAccessButton({ grantable, grants }: { grantable: AdminPermission[]; grants: FeatureGrantItem[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <Button type="button" variant="secondary" size="md" icon={<KeyRound className="w-4 h-4" />} onClick={() => setOpen(true)}>
        Beri Akses Fitur
      </Button>
      {/* Disembunyikan, bukan dilepas, agar akses yang baru diberikan tidak hilang saat ditutup-buka */}
      <div
        className={`fixed inset-0 z-50 items-center justify-center p-4 bg-black/50 backdrop-blur-xs ${open ? "flex" : "hidden"}`}
        role="dialog"
        aria-modal="true"
        aria-label="Beri akses fitur ke anggota"
        onClick={() => setOpen(false)}
      >
        <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl shadow-xl" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup"
            className="absolute top-3 right-3 z-10 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <FeatureAccessManager grantable={grantable} initialGrants={grants} />
        </div>
      </div>
    </>
  );
}

export function RolesPage({ canManage, limited, roles, members, currentEmail, grantable = [], grants = [], division }: RolesPageProps) {
  return (
    <div className="flex-1 bg-[#F9F9F8] dark:bg-[#09090b] min-h-screen py-6 px-4 sm:px-8 transition-colors">
      <div className="max-w-4xl mx-auto space-y-6">
        {canManage ? (
          <RoleManager
            initialRoles={roles}
            initialMembers={members}
            currentEmail={currentEmail}
            headerAction={<FeatureAccessButton grantable={grantable} grants={grants} />}
          />
        ) : limited ? (
          <>
            {/* Utama untuk kadiv/katim: beri akses per fitur */}
            <FeatureAccessManager grantable={grantable} initialGrants={grants} division={division} />
            <LimitedRoleManager roles={roles} initialMembers={members} currentEmail={currentEmail} />
          </>
        ) : (
          <div className="bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-zinc-800 rounded-xl p-6 shadow-xs flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-sm sm:text-base font-bold text-[#18181b] dark:text-zinc-100">
                Akses Terbatas
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Halaman Role hanya dapat dibuka oleh Ketua Umum, Wakil Ketua, dan Developer.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
