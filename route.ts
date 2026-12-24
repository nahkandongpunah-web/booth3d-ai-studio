import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ ok: true, app: "Booth3D AI Studio" });
}
