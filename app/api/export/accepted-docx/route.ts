import { NextResponse, connection } from "next/server";
import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { createClient } from "@/utils/supabase/server";
import { getAdminAccess, hasPermission } from "@/utils/adminAccess";
import { JAKARTA_TIME_ZONE } from "@/utils/jakartaTime";

// Ekspor DOCX formal anggota yang diterima: No, Nama, NIM, Fakultas, Jabatan (= divisi diterima), urut jabatan lalu nama.

export const maxDuration = 60;

interface AcceptedRow {
  full_name: string | null;
  nim: string | null;
  fakultas: string | null;
  accepted_division_name: string | null;
}

/** "Werkudara - Elektronika" -> "Anggota Tim Werkudara Divisi Elektronika"; non-teknis -> "Anggota Divisi Bendahara" */
const jabatanOf = (division: string | null) => {
  if (!division) return "-";
  const [team, ...rest] = division.split(" - ");
  return rest.length ? `Anggota Tim ${team.trim()} Divisi ${rest.join(" - ").trim()}` : `Anggota Divisi ${division.trim()}`;
};

const cell = (text: string, opts: { header?: boolean; width: number; center?: boolean }) =>
  new TableCell({
    width: { size: opts.width, type: WidthType.PERCENTAGE },
    shading: opts.header ? { type: ShadingType.CLEAR, color: "auto", fill: "D9D9D9" } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    children: [
      new Paragraph({
        alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [new TextRun({ text, bold: opts.header })],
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
      .select("full_name, nim, fakultas, accepted_division_name")
      .eq("assessment_status", "diterima");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const rows = ((data as AcceptedRow[]) || []).sort(
      (a, b) =>
        (a.accepted_division_name || "~").localeCompare(b.accepted_division_name || "~", "id") ||
        (a.full_name || "").localeCompare(b.full_name || "", "id", { sensitivity: "base" })
    );

    const now = new Date();
    const year = new Intl.DateTimeFormat("id-ID", { timeZone: JAKARTA_TIME_ZONE, year: "numeric" }).format(now);
    const longDate = new Intl.DateTimeFormat("id-ID", {
      timeZone: JAKARTA_TIME_ZONE,
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(now);
    const centered = (text: string, bold = false, after = 0) =>
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children: [new TextRun({ text, bold })] });
    const widths = { no: 5, name: 24, nim: 14, fakultas: 25, jabatan: 32 };

    const doc = new Document({
      styles: { default: { document: { run: { font: "Times New Roman", size: 24 } } } },
      sections: [
        {
          properties: { page: { margin: { top: 1440, bottom: 1440, left: 1701, right: 1440 } } },
          children: [
            centered("DAFTAR ANGGOTA BARU", true),
            centered("UKM ROBOTIKA UNIVERSITAS SEBELAS MARET", true),
            centered(`HASIL OPEN RECRUITMENT TAHUN ${year}`, true, 360),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  tableHeader: true,
                  children: [
                    cell("No", { header: true, width: widths.no, center: true }),
                    cell("Nama", { header: true, width: widths.name, center: true }),
                    cell("NIM", { header: true, width: widths.nim, center: true }),
                    cell("Fakultas", { header: true, width: widths.fakultas, center: true }),
                    cell("Jabatan", { header: true, width: widths.jabatan, center: true }),
                  ],
                }),
                ...rows.map(
                  (r, i) =>
                    new TableRow({
                      children: [
                        cell(String(i + 1), { width: widths.no, center: true }),
                        cell(r.full_name || "-", { width: widths.name }),
                        cell(r.nim || "-", { width: widths.nim, center: true }),
                        cell(r.fakultas || "-", { width: widths.fakultas }),
                        cell(jabatanOf(r.accepted_division_name), { width: widths.jabatan }),
                      ],
                    })
                ),
              ],
            }),
            new Paragraph({
              spacing: { before: 240 },
              children: [new TextRun({ text: `Jumlah anggota baru: ${rows.length} orang.` })],
            }),
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              spacing: { before: 480 },
              children: [new TextRun({ text: `Surakarta, ${longDate}` })],
            }),
          ],
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    const dateStamp = new Intl.DateTimeFormat("en-CA", { timeZone: JAKARTA_TIME_ZONE }).format(now);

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
