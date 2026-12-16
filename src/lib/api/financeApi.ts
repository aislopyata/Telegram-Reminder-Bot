import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { resolveWebAppUser, WebAppAuthError } from "@/lib/telegram/webAppAuth";
import {
  canAccessTracker,
  getOrCreateTrackerForOwner,
  getSummaryByMonth,
  listAccessibleTrackers,
  listCategories,
  listExpensesByMonth,
  listTrackerShares,
} from "@/lib/services/finance";
import { listFriends } from "@/lib/services/friends";

const bodyCache = new WeakMap<Request, Record<string, unknown>>();

export async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const cached = bodyCache.get(req);
  if (cached) return cached;
  const body = (await req.json()) as Record<string, unknown>;
  bodyCache.set(req, body);
  return body;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/;

export function unauthorized(message = "Unauthorized") {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function forbidden(message = "Forbidden") {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function notFound(message = "Not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export async function authenticate(req: Request) {
  const header = req.headers.get("x-telegram-init-data");
  let initData = header ?? "";
  if (!initData && req.method !== "GET") {
    try {
      const body = await readJsonBody(req);
      initData = typeof body.initData === "string" ? body.initData : "";
    } catch {
      return { error: badRequest("Invalid JSON body") } as const;
    }
  }
  try {
    return { user: await resolveWebAppUser(initData) } as const;
  } catch (error) {
    if (error instanceof WebAppAuthError) return { error: unauthorized(error.message) } as const;
    throw error;
  }
}

export async function requireAccessibleTracker(trackerId: string, userId: string) {
  if (typeof trackerId !== "string" || trackerId.length === 0) {
    return { error: badRequest("trackerId is required") } as const;
  }
  const access = await canAccessTracker(getDb(), trackerId, userId);
  if (!access.ok) return { error: forbidden("No access to this tracker") } as const;
  return { isOwner: access.isOwner } as const;
}

export function validMonth(month: string | null): string | null {
  return month && MONTH_RE.test(month) ? month : null;
}

export function validDate(date: unknown, month: string): date is string {
  if (typeof date !== "string" || !DATE_RE.test(date)) return false;
  if (date.slice(0, 7) !== month) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

export function parseAmountCents(value: unknown): number | null {
  const raw = typeof value === "number" ? value.toString() : typeof value === "string" ? value.trim() : "";
  if (!/^\d+([.,]\d{1,2})?$/.test(raw)) return null;
  const cents = Math.round(Number(raw.replace(",", ".")) * 100);
  if (!Number.isFinite(cents) || cents <= 0 || !Number.isSafeInteger(cents)) return null;
  return cents;
}

export async function financeState(
  user: { id: string; firstName: string; telegramUsername: string | null },
  month: string,
  requestedTrackerId?: string | null,
) {
  const db = getDb();
  const trackers = await listAccessibleTrackers(db, user.id);
  const own = trackers.find((t) => t.isOwner);
  if (!own) {
    // Creates the personal tracker on first WebApp visit.
    const created = await getOrCreateTrackerForOwner(db, user.id);
    trackers.unshift({
      trackerId: created.id,
      ownerUserId: user.id,
      ownerFirstName: user.firstName,
      ownerUsername: user.telegramUsername,
      isOwner: true,
    });
  }
  // Switching to a friend's tracker is allowed only for trackers already in
  // the accessible list — a forged trackerId in the query is ignored.
  const selected = requestedTrackerId
    ? trackers.find((t) => t.trackerId === requestedTrackerId)
    : undefined;
  const tracker = selected ?? trackers.find((t) => t.isOwner) ?? trackers[0]!;
  const trackerId = tracker.trackerId;
  const isOwner = tracker.isOwner;
  const [categories, expenses, summary, shares, friends] = await Promise.all([
    listCategories(db, trackerId),
    listExpensesByMonth(db, trackerId, month),
    getSummaryByMonth(db, trackerId, month),
    listTrackerShares(db, trackerId),
    isOwner ? listFriends(db, user.id) : Promise.resolve([]),
  ]);
  return {
    user: { id: user.id, firstName: user.firstName, telegramUsername: user.telegramUsername },
    month,
    trackers: trackers.map((t) => ({
      trackerId: t.trackerId,
      ownerUserId: t.ownerUserId,
      ownerFirstName: t.ownerFirstName,
      ownerUsername: t.ownerUsername,
      isOwner: t.isOwner,
    })),
    trackerId,
    isOwner,
    categories: categories.map((c) => ({ id: c.id, name: c.name })),
    expenses: expenses.map((e) => ({
      id: e.id,
      category: e.categoryName,
      amount: e.amountCents / 100,
      description: e.description,
      spentOn: e.spentOn,
      createdByUserId: e.createdByUserId,
    })),
    summary: summary.map((s) => ({ category: s.categoryName, total: s.totalCents / 100 })),
    shares: shares.map((s) => ({
      userId: s.userId,
      firstName: s.firstName,
      telegramUsername: s.telegramUsername,
    })),
    friends: friends.map((f) => ({
      id: f.id,
      firstName: f.firstName,
      telegramUsername: f.telegramUsername,
    })),
  };
}
