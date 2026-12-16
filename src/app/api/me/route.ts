import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isValidTimeZone } from "@/lib/time";
import { setUserTimezone } from "@/lib/services/users";
import {
  authenticateWebApp,
  badRequest,
  readJsonBody,
  serviceError,
  str,
} from "@/lib/api/webAppApi";
import type { MeState } from "@/lib/webapp/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function toState(user: Awaited<ReturnType<typeof setUserTimezone>>): MeState {
  return {
    user: {
      id: user.id,
      firstName: user.firstName,
      telegramUsername: user.telegramUsername,
      timeZone: user.timeZone,
      timezoneConfirmed: user.timezoneConfirmed,
    },
    zone: user.timeZone ?? "UTC",
  };
}

export async function GET(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  return NextResponse.json(toState(auth.user));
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
  const timeZone = str(body.timeZone);
  if (!isValidTimeZone(timeZone)) return badRequest("Неизвестный часовой пояс");
  try {
    return NextResponse.json(toState(await setUserTimezone(getDb(), auth.user.id, timeZone)));
  } catch (error) {
    return serviceError(error);
  }
}
