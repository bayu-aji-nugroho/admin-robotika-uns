import { LoansPage } from "@/components/pages/LoansPage";
import { createClient } from "@/utils/supabase/server";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getAdminAccess, hasPermission } from "@/utils/adminAccess";

export const instant = false;

export const metadata: Metadata = {
  title: "Peminjaman Ruang & Barang - Robotika Universitas Sebelas Maret",
  description: "Konfirmasi pengajuan peminjaman ruang sekre dan barang dari anggota.",
};

export default async function PeminjamanRoute() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect("/");
  }

  const access = await getAdminAccess(supabase, user.email);
  if (!access) {
    await supabase.auth.signOut();
    redirect(`/?error=unauthorized_email&email=${encodeURIComponent(user.email)}`);
  }

  const [loans, settings] = await Promise.all([
    supabase
      .from("loan_requests")
      .select("id, requester_name, kind, item, start_at, end_at, purpose, status, admin_note, created_at")
      .order("created_at", { ascending: false })
      .limit(300),
    supabase.from("member_settings").select("loan_se_path").eq("id", 1).maybeSingle(),
  ]);

  const sePath = settings.data?.loan_se_path ?? null;
  return (
    <LoansPage
      loans={loans.data || []}
      seUrl={sePath ? supabase.storage.from("member-docs").getPublicUrl(sePath).data.publicUrl : null}
      canManage={hasPermission(access, "loans.manage")}
    />
  );
}
