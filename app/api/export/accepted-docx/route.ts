import { NextResponse, connection } from "next/server";
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { createClient } from "@/utils/supabase/server";
import { getAdminAccess, hasPermission } from "@/utils/adminAccess";
import { JAKARTA_TIME_ZONE } from "@/utils/jakartaTime";

// Ekspor DOCX anggota yang diterima: No, Nama, NIM, Divisi (urut divisi lalu nama).

export const maxDuration = 60;

interface AcceptedRow {
  full_name: string | null;
  nim: string | null;
  accepted_division_name: string | null;
}

const cell = (text: string, opts: { header?: boolean; width: number; center?: boolean }) =>
  new TableCell({
    width: { size: opts.width, type: WidthType.PERCENTAGE },
    shading: opts.header ? { type: ShadingType.CLEAR, color: "auto", fill: "B22234" } : undefined,
    children: [
      new Paragraph({
        alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [new TextRun({ text, bold: opts.header, color: opts.header ? "FFFFFF" : undefined })],
      }),
    ],
  });

export async function GET() {
  // Selalu dinamis (butuh cookie sesi); di luar try agar tidak ikut tertangkap saat build
  await connection();
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !user.email) {
      return NextResponse.json({ error: "Sesi tidak sah. Silakan login kembali." }, { status: 401 });
    }

    const access = await getAdminAccess(supabase, user.email);
    if (!hasPermission(access, "applicants.view")) {
      return NextResponse.json(
        { error: "Akses ditolak: Role Anda tidak memiliki hak melihat pendaftar." },
        { status: 403 }
      );
    }

    const { data, error } = await supabase
      .from("view_registrations")
      .select("full_name, nim, accepted_division_name")
      .eq("assessment_status", "diterima");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const rows = ((data as AcceptedRow[]) || []).sort(
      (a, b) =>
        (a.accepted_division_name || "~").localeCompare(b.accepted_division_name || "~", "id") ||
        (a.full_name || "").localeCompare(b.full_name || "", "id", { sensitivity: "base" })
    );

    const doc = new Document({
      styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
      sections: [
        {
          children: [
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: "Daftar Anggota Diterima OPREC Robotika UNS", bold: true })],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 240 },
              children: [new TextRun({ text: `Total: ${rows.length} orang`, color: "666666" })],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  tableHeader: true,
                  children: [
                    cell("No", { header: true, width: 8, center: true }),
                    cell("Nama", { header: true, width: 42 }),
                    cell("NIM", { header: true, width: 18 }),
                    cell("Divisi", { header: true, width: 32 }),
                  ],
                }),
                ...rows.map(
                  (r, i) =>
                    new TableRow({
                      children: [
                        cell(String(i + 1), { width: 8, center: true }),
                        cell(r.full_name || "-", { width: 42 }),
                        cell(r.nim || "-", { width: 18 }),
                        cell(r.accepted_division_name || "Belum ditetapkan", { width: 32 }),
                      ],
                    })
                ),
              ],
            }),
          ],
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    const dateStamp = new Intl.DateTimeFormat("en-CA", { timeZone: JAKARTA_TIME_ZONE }).format(new Date());

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="Anggota_Diterima_Robotika_UNS_${dateStamp}.docx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    console.error("Ekspor DOCX anggota diterima gagal:", err);
    return NextResponse.json(
      { error: `Gagal membuat DOCX: ${err instanceof Error ? err.message : "kesalahan tidak diketahui"}` },
      { status: 500 }
    );
  }
}
