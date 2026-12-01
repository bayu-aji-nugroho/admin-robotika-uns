import { AcceptedMembersPage } from "@/components/pages/AcceptedMembersPage";
import { createClient } from "@/utils/supabase/server";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getAdminAccess, hasPermission } from "@/utils/adminAccess";

export const instant = false;

export const metadata: Metadata = {
  title: "Anggota Diterima - Robotika Universitas Sebelas Maret",
  description: "Tentukan calon anggota yang diterima per tim dan divisi.",
};

export default async function DiterimaRoute() {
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

  if (!hasPermission(access, "applicants.view")) {
    redirect("/dashboard");
  }

  const [members, divisions] = await Promise.all([
    supabase
      .from("view_registrations")
      .select(
        "id, full_name, nim, prodi, angkatan, primary_division_id, secondary_division_id, accepted_division_id, assessment_status"
      )
      .eq("status", "submitted")
      .order("full_name"),
    supabase
      .from("divisions")
      .select("id, name, category")
      .eq("is_active", true)
      .order("category")
      .order("name"),
  ]);

  return (
    <AcceptedMembersPage
      members={members.data || []}
      divisions={divisions.data || []}
      canAssess={hasPermission(access, "applicants.assess")}
      error={members.error ? "Data pendaftar gagal dimuat. Muat ulang halaman." : null}
    />
  );
}
