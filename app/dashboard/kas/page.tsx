import { DuesPage } from "@/components/pages/DuesPage";
import { createClient } from "@/utils/supabase/server";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getAdminAccess, hasPermission } from "@/utils/adminAccess";

export const instant = false;

export const metadata: Metadata = {
  title: "Uang Kas Anggota - Robotika Universitas Sebelas Maret",
  description: "Pencatatan pembayaran uang kas anggota per bulan.",
};

export default async function KasRoute() {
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

  const [members, settings, dues] = await Promise.all([
    supabase
      .from("view_registrations")
      .select("id, full_name, nim, accepted_division_name")
      .eq("assessment_status", "diterima")
      .order("full_name"),
    supabase.from("member_settings").select("dues_amount, dues_start_month").eq("id", 1).maybeSingle(),
    supabase.from("member_dues").select("applicant_id, period"),
  ]);

  return (
    <DuesPage
      members={members.data || []}
      amount={settings.data?.dues_amount ?? 0}
      startMonth={settings.data?.dues_start_month ?? null}
      paid={(dues.data || []).map((d) => `${d.applicant_id}:${d.period}`)}
      canManage={hasPermission(access, "kas.manage")}
    />
  );
}
