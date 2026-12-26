import { createClient } from "@/utils/supabase/server";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getAdminAccess } from "@/utils/adminAccess";
import { MenuVisibilityManager } from "@/components/organisms/MenuVisibilityManager";

export const instant = false;

export const metadata: Metadata = {
  title: "Pengaturan - Robotika Universitas Sebelas Maret",
  description: "Atur kategori menu sidebar yang tampil untuk semua admin.",
};

export default async function MenuSettingsRoute() {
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

  if (!access.isSuperadmin) {
    redirect("/dashboard");
  }

  const { data } = await supabase.from("admin_settings").select("hidden_menus").eq("id", 1).maybeSingle();

  return (
    <div className="flex-1 bg-[#F9F9F8] dark:bg-[#09090b] min-h-screen py-6 px-4 sm:px-8 transition-colors">
      <div className="max-w-4xl mx-auto space-y-6">
        <MenuVisibilityManager initialHidden={(data?.hidden_menus as string[] | null) || []} />
      </div>
    </div>
  );
}
