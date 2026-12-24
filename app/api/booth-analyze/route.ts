import { NextResponse } from "next/server";

export async function POST() {
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({
      configured: false,
      message: "AI belum diaktifkan. Kunci AI harus dipasang di server, bukan di browser."
    }, { status: 200 });
  }

  return NextResponse.json({
    configured: true,
    message: "Kunci AI terdeteksi di server. Endpoint analisis gambar belum diimplementasikan."
  }, { status: 200 });
}
