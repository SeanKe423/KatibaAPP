import { NextResponse } from "next/server";
import { getCacheInfo } from "@/lib/constitution-service";

export async function GET() {
  try {
    const info = await getCacheInfo();
    return NextResponse.json(info);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
