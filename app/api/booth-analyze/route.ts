
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const key = process.env.GEMINI_API_KEY;

    if (!key) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY belum dipasang di Vercel. Buka Settings → Environment Variables." },
        { status: 503 }
      );
    }

    const form = await request.formData();
    const image = form.get("image");

    if (!(image instanceof File)) {
      return NextResponse.json(
        { error: "Gambar referensi belum diterima." },
        { status: 400 }
      );
    }

    if (!image.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "File harus berupa gambar." },
        { status: 400 }
      );
    }

    if (image.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran gambar maksimal 10 MB." },
        { status: 413 }
      );
    }

    const bytes = Buffer.from(await image.arrayBuffer());

    const prompt = `Analisis gambar booth pameran ini dan ubah menjadi rancangan geometri 3D sederhana yang terdiri dari komponen terpisah.

Kembalikan HANYA JSON valid tanpa markdown dengan format:
{"components":[{"name":"Platform","size":[6,0.18,4],"position":[0,0.09,0],"color":"#64748b"}]}

Gunakan satuan meter. Buat komponen yang terlihat seperti platform/lantai, dinding/panel, rangka/tiang, fascia/header, meja resepsionis, rak/display, signage, dan elemen lain yang benar-benar tampak. Jangan memaksakan komponen yang tidak terlihat.

Posisi x,y,z dengan lantai pada y=0 dan pusat booth dekat x=0,z=0. Ukuran harus positif dan masuk akal untuk booth pameran, lebar total umumnya 2-10 m dan tinggi 2-5 m.

Gunakan warna material yang mendekati gambar dalam format hex. Maksimal 30 komponen.

Jika dimensi tidak dapat diketahui, buat perkiraan visual yang masuk akal; jangan mengklaim presisi produksi.`;

    const upstream = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
        encodeURIComponent(key),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: image.type,
                    data: bytes.toString("base64")
                  }
                }
              ]
            }
          ],
          generationConfig: {
            responseMimeType: "application/json"
          }
        })
      }
    );

    const data = await upstream.json();

    if (!upstream.ok) {
      const detail =
        data?.error?.message || "Gemini API menolak permintaan.";

      return NextResponse.json(
        { error: detail },
        { status: upstream.status >= 500 ? 502 : 400 }
      );
    }

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || "")
        .join("\n") || "";

    if (!text) {
      return NextResponse.json(
        { error: "AI tidak mengembalikan teks. Periksa kuota dan model Gemini." },
        { status: 502 }
      );
    }

    const cleaned = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    if (!Array.isArray(parsed.components)) {
      return NextResponse.json(
        { error: "Format hasil AI tidak sesuai." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      components: parsed.components.slice(0, 30)
    });

  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Kesalahan server saat menganalisis gambar.";

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
