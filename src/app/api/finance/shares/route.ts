import { NextResponse } from "next/server";
import {
  authenticate,
  badRequest,
  financeState,
  forbidden,
  readJsonBody,
  requireAccessibleTracker,
  validMonth,
} from "@/lib/api/financeApi";
import { getDb } from "@/lib/db";
import { addTrackerShare, removeTrackerShare } from "@/lib/services/finance";
import { listFriends } from "@/lib/services/friends";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return badRequest("Invalid JSON body");
  }
  const trackerId = typeof body.trackerId === "string" ? body.trackerId : "";
  const friendId = typeof body.friendId === "string" ? body.friendId : "";
  if (!trackerId || !friendId) return badRequest("trackerId and friendId are required");
  const access = await requireAccessibleTracker(trackerId, auth.user.id);
  if ("error" in access) return access.error;
  if (!access.isOwner) return forbidden("Only the tracker owner can share access");

  const friends = await listFriends(getDb(), auth.user.id);
  if (!friends.some((f) => f.id === friendId)) return forbidden("Friend not found");

  await addTrackerShare(getDb(), trackerId, friendId);
  const month = validMonth(typeof body.month === "string" ? body.month : null) ?? new Date().toISOString().slice(0, 7);
  return NextResponse.json(await financeState(auth.user, month));
}

export async function DELETE(req: Request) {
  const auth = await authenticate(req);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return badRequest("Invalid JSON body");
  }
  const trackerId = typeof body.trackerId === "string" ? body.trackerId : "";
  const friendId = typeof body.friendId === "string" ? body.friendId : "";
  if (!trackerId || !friendId) return badRequest("trackerId and friendId are required");
  const access = await requireAccessibleTracker(trackerId, auth.user.id);
  if ("error" in access) return access.error;
  if (!access.isOwner) return forbidden("Only the tracker owner can revoke access");

  await removeTrackerShare(getDb(), trackerId, friendId);
  const month = validMonth(typeof body.month === "string" ? body.month : null) ?? new Date().toISOString().slice(0, 7);
  return NextResponse.json(await financeState(auth.user, month));
}
