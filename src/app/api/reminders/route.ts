import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isValidTimeZone, zonedWallClockToUtc } from "@/lib/time";
import type { UserRecord } from "@/lib/services/users";
import { listFriends } from "@/lib/services/friends";
import {
  createReminder,
  deleteReminder,
  friendRecipient,
  getReminderForOwner,
  listReminders,
  ReminderServiceError,
  setReminderEnabled,
  updateReminder,
  type ResolvedReminderInput,
} from "@/lib/services/reminders";
import {
  authenticateWebApp,
  badRequest,
  bool,
  intArray,
  isoDate,
  localTime,
  notFound,
  readJsonBody,
  serviceError,
  str,
} from "@/lib/api/webAppApi";
import type { FriendDto, RemindersState } from "@/lib/webapp/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function remindersState(user: UserRecord, page: number): Promise<RemindersState> {
  const db = getDb();
  const [listing, friends] = await Promise.all([
    listReminders(db, user.id, page),
    listFriends(db, user.id),
  ]);
  const items = await Promise.all(
    listing.items.map(async (reminder) => {
      const full = (await getReminderForOwner(db, reminder.id, user.id)) ?? reminder;
      const recipient = friendRecipient(full);
      const friend: FriendDto | null = recipient
        ? {
            id: recipient.id,
            firstName: recipient.firstName,
            telegramUsername: recipient.telegramUsername,
          }
        : null;
      return {
        id: full.id,
        text: full.text,
        type: full.type,
        recurrenceType: full.recurrenceType,
        scheduledAtUtc: full.scheduledAtUtc?.toISOString() ?? null,
        localTime: full.localTime,
        timeZone: full.timeZone,
        recurrenceDays: full.recurrenceDays,
        nextRunAtUtc: full.nextRunAtUtc?.toISOString() ?? null,
        status: full.status,
        friend,
      };
    }),
  );
  return {
    items,
    page: listing.page,
    total: listing.total,
    totalPages: listing.totalPages,
    friends: friends.map((friend) => ({
      id: friend.id,
      firstName: friend.firstName,
      telegramUsername: friend.telegramUsername,
    })),
    zone: user.timeZone ?? "UTC",
  };
}

function parseInput(body: Record<string, unknown>, user: UserRecord): ResolvedReminderInput {
  const text = str(body.text);
  const type = body.type === "ONCE" || body.type === "RECURRING" ? body.type : null;
  if (!type) throw new ReminderServiceError("INVALID_INPUT");

  const requestedZone = str(body.timeZone);
  const timeZone = isValidTimeZone(requestedZone) ? requestedZone : user.timeZone ?? "UTC";

  let scheduledAtUtc: Date | null = null;
  let localTimeValue: string | null = null;
  let recurrenceType: "WEEKLY" | "MONTHLY" | null = null;
  let recurrenceDays: number[] = [];

  if (type === "ONCE") {
    const date = isoDate(body.date);
    const time = localTime(body.time);
    if (!date || !time) throw new ReminderServiceError("INVALID_SCHEDULE");
    try {
      scheduledAtUtc = zonedWallClockToUtc(
        date,
        Number(time.slice(0, 2)),
        Number(time.slice(3, 5)),
        timeZone,
      );
    } catch {
      throw new ReminderServiceError("INVALID_SCHEDULE");
    }
    if (scheduledAtUtc.getTime() <= Date.now()) {
      throw new ReminderServiceError("PAST_TIME");
    }
  } else {
    if (body.recurrenceType !== "WEEKLY" && body.recurrenceType !== "MONTHLY") {
      throw new ReminderServiceError("INVALID_SCHEDULE");
    }
    recurrenceType = body.recurrenceType;
    localTimeValue = localTime(body.time);
    const maxDay = recurrenceType === "WEEKLY" ? 7 : 31;
    recurrenceDays = intArray(body.recurrenceDays, 1, maxDay) ?? [];
  }

  const friendUserId = str(body.friendUserId) || null;
  return {
    text,
    type,
    recurrenceType,
    scheduledAtUtc,
    localTime: localTimeValue,
    timeZone,
    recurrenceDays,
    friendUserId,
  };
}

function requestedPage(body: Record<string, unknown>): number {
  const page = Number(body.page);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export async function GET(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  const page = Number(new URL(req.url).searchParams.get("page") ?? "1");
  try {
    return NextResponse.json(
      await remindersState(auth.user, Number.isInteger(page) && page >= 1 ? page : 1),
    );
  } catch (error) {
    return serviceError(error);
  }
}

export async function POST(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return badRequest("Некорректный JSON");
  }
  const action = str(body.action) || "create";
  const page = requestedPage(body);
  try {
    if (action === "setEnabled") {
      const id = str(body.id);
      const enabled = bool(body.enabled);
      if (!id || enabled === null) return badRequest("Нужны id и enabled");
      const updated = await setReminderEnabled(getDb(), id, auth.user.id, enabled);
      if (!updated) return notFound("Напоминание не найдено");
      return NextResponse.json(await remindersState(auth.user, page));
    }
    if (action !== "create") return badRequest("Неизвестное действие");
    await createReminder(getDb(), auth.user.id, parseInput(body, auth.user));
    return NextResponse.json(await remindersState(auth.user, 1));
  } catch (error) {
    return serviceError(error);
  }
}

export async function PATCH(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return badRequest("Некорректный JSON");
  }
  const id = str(body.id);
  if (!id) return badRequest("Нужен id напоминания");
  try {
    await updateReminder(getDb(), id, auth.user.id, parseInput(body, auth.user));
    return NextResponse.json(await remindersState(auth.user, requestedPage(body)));
  } catch (error) {
    return serviceError(error);
  }
}

export async function DELETE(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return badRequest("Некорректный JSON");
  }
  const id = str(body.id);
  if (!id) return badRequest("Нужен id напоминания");
  try {
    await deleteReminder(getDb(), id, auth.user.id);
    return NextResponse.json(await remindersState(auth.user, requestedPage(body)));
  } catch (error) {
    return serviceError(error);
  }
}
