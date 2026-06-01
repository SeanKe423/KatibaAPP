import { NextResponse } from "next/server";
import { getChapters } from "@/lib/constitution-service";

export async function GET() {
  try {
    const chapters = await getChapters();
    return NextResponse.json(chapters);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
