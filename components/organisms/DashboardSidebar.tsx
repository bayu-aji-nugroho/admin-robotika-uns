"use client";

import React, { useEffect, useState } from "react";
import { SidebarHeader } from "@/components/molecules/SidebarHeader";
import { NavSection } from "@/components/molecules/NavSection";
import { NavItem } from "@/components/atoms/NavItem";
import { Sliders, Users, BarChart3, ShieldCheck, CalendarClock, BookOpen, Bell, Eye, QrCode, ClipboardCheck, Award, Wallet, Package, Settings, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { useLocalStorageValue } from "@/utils/useLocalStorageValue";

interface UserProfile {
  name: string;
  email: string;
  oprecRole: string;
  divisionRole: string;
  avatarUrl?: string;
  isSuperadmin?: boolean;
  canAssignLimited?: boolean;
  /** Role Viewer: hanya lihat */
  isViewer?: boolean;
  /** Hak efektif (role + fitur tambahan per orang); undefined = belum dimuat */
  permissions?: string[];
}

export interface MenuItem {
  label: string;
  icon: LucideIcon;
  href: string;
  /** Cocok persis (bukan awalan path) */
  exact?: boolean;
  /** Tampil bila punya salah satu hak ini */
  anyOf: string[];
}

export const GENERAL_MENU: MenuItem[] = [
  { label: "Absen", icon: QrCode, href: "/dashboard/acara", anyOf: ["events.manage"] },
  { label: "Anggota", icon: Award, href: "/dashboard/diterima", anyOf: ["applicants.view"] },
  { label: "Notifikasi", icon: Bell, href: "/dashboard/notifikasi", exact: true, anyOf: ["announcements.send"] },
  { label: "Uang Kas", icon: Wallet, href: "/dashboard/kas", anyOf: ["kas.manage"] },
  { label: "Peminjaman", icon: Package, href: "/dashboard/peminjaman", anyOf: ["loans.manage"] },
];

export const OPREC_MENU: MenuItem[] = [
  { label: "Pengaturan OPREC", icon: Sliders, href: "/dashboard/pengaturan", exact: true, anyOf: ["oprec.settings", "interview.manage"] },
  { label: "Daftar Pendaftar", icon: Users, href: "/dashboard", exact: true, anyOf: ["applicants.view"] },
  { label: "Jadwal Wawancara", icon: CalendarClock, href: "/dashboard/jadwal", anyOf: ["interview.schedule", "interview.sessions", "interview.manage"] },
  { label: "Penilaian", icon: ClipboardCheck, href: "/dashboard/penilaian", anyOf: ["grades.manage", "applicants.assess"] },
  { label: "Statistik", icon: BarChart3, href: "/dashboard/statistik", exact: true, anyOf: ["applicants.view"] },
];

interface DashboardSidebarProps {
  currentPath?: string;
  className?: string;
  initialProfile?: UserProfile;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function DashboardSidebar({
  currentPath = "/dashboard",
  className = "",
  initialProfile,
  isCollapsed = false,
  onToggleCollapse,
}: DashboardSidebarProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile>(
    initialProfile || {
      name: "Pengurus Robotika",
      email: "",
      oprecRole: "admin",
      divisionRole: "pengurus",
    }
  );
  // Menu yang disembunyikan superadmin untuk semua admin (href)
  const [hiddenMenus, setHiddenMenus] = useState<string[]>([]);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isResizing, setIsResizing] = useState<boolean>(false);

  // Lebar kustom sidebar tersimpan di localStorage; selama drag pakai dragWidth
  const [savedWidthRaw, setSavedWidth] = useLocalStorageValue("sidebar_custom_width");
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const savedWidth = parseInt(savedWidthRaw || "", 10);
  const persistedWidth =
    !isNaN(savedWidth) && savedWidth >= 200 && savedWidth <= 450 ? savedWidth : 270;
  const sidebarWidth = dragWidth ?? persistedWidth;

  // Event listener untuk resize dengan kursor mouse
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = e.clientX;
      if (newWidth < 130) {
        if (!isCollapsed && onToggleCollapse) {
          onToggleCollapse();
        }
      } else {
        if (isCollapsed && onToggleCollapse) {
          onToggleCollapse();
        }
        const clampedWidth = Math.min(Math.max(newWidth, 200), 450);
        setDragWidth(clampedWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setSavedWidth(String(sidebarWidth));
      setDragWidth(null);
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, isCollapsed, onToggleCollapse, sidebarWidth, setSavedWidth]);

  useEffect(() => {
    async function loadUser() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user && user.email) {
          void supabase
            .from("admin_settings")
            .select("hidden_menus")
            .eq("id", 1)
            .maybeSingle()
            .then(({ data }) => setHiddenMenus((data?.hidden_menus as string[] | null) || []));
          const { data: whitelistData } = await supabase
            .from("admin_whitelist")
            .select("full_name, role_oprec, role_division, is_superadmin, custom_permissions, admin_roles(permissions)")
            .eq("email", user.email.toLowerCase())
            .maybeSingle();

          setProfile({
            name:
              whitelistData?.full_name ||
              user.user_metadata?.full_name ||
              user.user_metadata?.name ||
              user.email.split("@")[0],
            email: user.email,
            oprecRole: whitelistData?.role_oprec || "-",
            divisionRole: whitelistData?.role_division || "-",
            avatarUrl:
              user.user_metadata?.avatar_url || user.user_metadata?.picture,
            isSuperadmin: Boolean(whitelistData?.is_superadmin),
            // Menu Role versi terbatas (hanya role yang boleh diberikan)
            canAssignLimited: Boolean(
              (whitelistData?.admin_roles as unknown as { permissions?: string[] } | null)?.permissions?.includes(
                "roles.assign_limited"
              )
            ),
            permissions: [
              ...((whitelistData?.admin_roles as unknown as { permissions?: string[] } | null)?.permissions || []),
              ...((whitelistData?.custom_permissions as string[] | null) || []),
            ],
            isViewer:
              !whitelistData?.is_superadmin &&
              Boolean(
                (whitelistData?.admin_roles as unknown as { permissions?: string[] } | null)?.permissions?.includes(
                  "viewer.readonly"
                )
              ),
          });
        }
      } catch {
        // Biarkan default fallback profile
      }
    }

    loadUser();
  }, []);

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/");
      router.refresh();
    } catch {
      router.push("/");
    } finally {
      setIsLoggingOut(false);
    }
  };

  // Menu disembunyikan bila tidak punya hak (sama dengan pengecekan di tiap halaman)
  const can = (keys: string[]) =>
    Boolean(profile.isSuperadmin || profile.isViewer || keys.some((k) => profile.permissions?.includes(k)));
  const visible = (menu: MenuItem[]) => menu.filter((m) => can(m.anyOf) && !hiddenMenus.includes(m.href));
  const renderItem = (m: MenuItem) => (
    <NavItem
      key={m.href}
      label={m.label}
      icon={m.icon}
      href={m.href}
      isActive={m.exact ? currentPath === m.href : currentPath.startsWith(m.href)}
      isCollapsed={isCollapsed}
    />
  );

  return (
    <aside
      style={{
        width: isCollapsed ? "72px" : `${sidebarWidth}px`,
      }}
      className={`h-screen sticky top-0 flex flex-col bg-white dark:bg-zinc-900 border-r border-[#E4E4E7] dark:border-zinc-800 shrink-0 z-30 select-none overflow-x-hidden ${isResizing ? "transition-none" : "transition-[width] duration-200 ease-in-out"
        } ${className}`}
    >
      {/* 1. Header: Card Akun & Action Icons (Avatar, Nama, Roles, Icon Logout, Icon Collapse) */}
      <SidebarHeader
        name={profile.name}
        oprecRole={profile.oprecRole}
        divisionRole={profile.divisionRole}
        avatarUrl={profile.avatarUrl}
        isCollapsed={isCollapsed}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
        onToggleCollapse={onToggleCollapse}
      />

      {/* Penanda role Viewer (hanya lihat) */}
      {profile.isViewer && (
        <div
          title="Role Viewer: Anda dapat melihat semua data tetapi tidak dapat mengubah apa pun."
          className={`mx-3 mt-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 ${
            isCollapsed ? "px-1 py-1.5 text-center text-[9px] font-bold" : "px-3 py-2 text-[11px] font-semibold"
          }`}
        >
          {isCollapsed ? (
            <Eye className="w-4 h-4 mx-auto" />
          ) : (
            <span className="flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 shrink-0" /> Mode Viewer · hanya lihat
            </span>
          )}
        </div>
      )}

      {/* 2. Scrollable Menu Sections (Bebas dari horizontal scrollbar) */}
      <div
        className={`flex-1 overflow-y-auto overflow-x-hidden ${isCollapsed ? "px-2 py-3 space-y-4" : "px-4 py-5 space-y-6"
          }`}
      >
        {/* Section # general: menu hanya tampil bila punya akses (superadmin & Viewer melihat semua) */}
        {visible(GENERAL_MENU).length > 0 && (
          <NavSection title="general" isCollapsed={isCollapsed}>
            {visible(GENERAL_MENU).map(renderItem)}
          </NavSection>
        )}

        {/* Section # oprec */}
        {visible(OPREC_MENU).length > 0 && (
          <NavSection title="oprec" isCollapsed={isCollapsed}>
            {visible(OPREC_MENU).map(renderItem)}
          </NavSection>
        )}

        {/* Section # akses (Hanya superadmin: ketua umum, wakil ketua, developer) */}
        {(profile.isSuperadmin || profile.canAssignLimited) && (
          <NavSection title="akses" isCollapsed={isCollapsed}>
            <NavItem
              label="Role"
              icon={ShieldCheck}
              href="/dashboard/role"
              isActive={currentPath === "/dashboard/role"}
              isCollapsed={isCollapsed}
            />
            {profile.isSuperadmin && (
              <NavItem
                label="Pengaturan"
                icon={Settings}
                href="/dashboard/menu"
                isActive={currentPath === "/dashboard/menu"}
                isCollapsed={isCollapsed}
              />
            )}
          </NavSection>
        )}

        {/* Section # bantuan (semua admin) */}
        <NavSection title="bantuan" isCollapsed={isCollapsed}>
          <NavItem
            label="Guide"
            icon={BookOpen}
            href="/dashboard/guide"
            isActive={currentPath === "/dashboard/guide"}
            isCollapsed={isCollapsed}
          />
        </NavSection>
      </div>

      {/* Resizable Drag Handle pada sisi kanan border (Desktop only) */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          setIsResizing(true);
        }}
        title="Tarik kursor untuk mengatur lebar sidebar"
        className="hidden md:block absolute top-0 -right-1 w-2 h-full cursor-col-resize hover:bg-[#B22234]/40 active:bg-[#B22234] transition-colors z-40 select-none group"
      >
        <div className="w-0.5 h-8 bg-zinc-300 dark:bg-zinc-600 rounded-full mx-auto my-auto relative top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </aside>
  );
}
