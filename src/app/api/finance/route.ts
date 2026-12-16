import { NextResponse } from "next/server";
import { authenticate, financeState, validMonth } from "@/lib/api/financeApi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const auth = await authenticate(req);
  if ("error" in auth) return auth.error;
  const url = new URL(req.url);
  const month = validMonth(url.searchParams.get("month")) ?? new Date().toISOString().slice(0, 7);
  const requestedTrackerId = url.searchParams.get("trackerId");
  try {
    return NextResponse.json(await financeState(auth.user, month, requestedTrackerId));
  } catch (error) {
    console.error("finance state failed", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
