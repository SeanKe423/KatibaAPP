import { NextResponse } from "next/server";
import { getRecentAmendments } from "@/lib/constitution-service";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get("limit") || "10");
  try {
    const amendments = await getRecentAmendments(limit);
    return NextResponse.json(amendments);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
