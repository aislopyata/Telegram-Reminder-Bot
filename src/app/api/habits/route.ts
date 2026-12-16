import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { todayInZone } from "@/lib/habits/stats";
import type { UserRecord } from "@/lib/services/users";
import {
  createHabit,
  disableHabitReminder,
  getHabitReminderSettings,
  getHabitStatistics,
  listActiveHabitsWithCompletion,
  setHabitCompletion,
  setHabitReminder,
  softDeleteHabit,
} from "@/lib/services/habits";
import {
  authenticateWebApp,
  badRequest,
  bool,
  isoDate,
  localTime,
  notFound,
  readJsonBody,
  serviceError,
  str,
} from "@/lib/api/webAppApi";
import type { HabitsState } from "@/lib/webapp/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function habitsState(user: UserRecord, date: string): Promise<HabitsState> {
  const db = getDb();
  const zone = user.timeZone ?? "UTC";
  const [habits, stats, reminder] = await Promise.all([
    listActiveHabitsWithCompletion(db, user.id, date),
    getHabitStatistics(db, user.id, zone),
    getHabitReminderSettings(db, user.id),
  ]);
  return {
    date,
    zone,
    habits: habits.map((habit) => ({
      id: habit.id,
      name: habit.name,
      completed: habit.completed,
    })),
    stats: {
      zone: stats.zone,
      today: stats.today,
      weekStart: stats.weekStart,
      weekEnd: stats.weekEnd,
      habits: stats.habits.map((item) => ({
        id: item.id,
        name: item.name,
        createdDate: item.createdDate,
        weekCompleted: item.weekCompleted,
        weekEligible: item.weekEligible,
        weekRate: item.weekRate,
        totalCompleted: item.totalCompleted,
        totalEligible: item.totalEligible,
        totalRate: item.totalRate,
      })),
    },
    reminder: {
      enabled: reminder.enabled,
      reminderTime: reminder.reminderTime,
      lastNotifiedDate: reminder.lastNotifiedDate,
    },
  };
}

function targetDate(body: Record<string, unknown>, user: UserRecord): string {
  const date = isoDate(body.date);
  return date ?? todayInZone(user.timeZone ?? "UTC");
}

export async function GET(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  const requested = isoDate(new URL(req.url).searchParams.get("date"));
  try {
    return NextResponse.json(
      await habitsState(auth.user, requested ?? todayInZone(auth.user.timeZone ?? "UTC")),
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
  const date = targetDate(body, auth.user);
  try {
    if (action === "create") {
      await createHabit(getDb(), auth.user.id, str(body.name));
    } else if (action === "setReminder") {
      const time = localTime(body.time);
      if (!time) return badRequest("Некорректное время");
      await setHabitReminder(getDb(), auth.user.id, time);
    } else if (action === "disableReminder") {
      await disableHabitReminder(getDb(), auth.user.id);
    } else {
      return badRequest("Неизвестное действие");
    }
    return NextResponse.json(await habitsState(auth.user, date));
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
  const date = isoDate(body.date);
  const habitId = str(body.habitId);
  const completed = bool(body.completed);
  if (!date || !habitId || completed === null) {
    return badRequest("Нужны date, habitId и completed");
  }
  try {
    const result = await setHabitCompletion(getDb(), auth.user.id, habitId, date, completed);
    if (result === "not_found") return notFound("Привычка не найдена");
    return NextResponse.json(await habitsState(auth.user, date));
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
  const habitId = str(body.id);
  if (!habitId) return badRequest("Нужен id привычки");
  try {
    const deleted = await softDeleteHabit(getDb(), habitId, auth.user.id);
    if (!deleted) return notFound("Привычка не найдена");
    return NextResponse.json(await habitsState(auth.user, targetDate(body, auth.user)));
  } catch (error) {
    return serviceError(error);
  }
}
