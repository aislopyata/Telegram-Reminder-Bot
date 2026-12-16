import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { resolveWebAppUser, WebAppAuthError } from "@/lib/telegram/webAppAuth";
import type { UserRecord } from "@/lib/services/users";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodyCache = new WeakMap<Request, Record<string, unknown>>();

export async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const cached = bodyCache.get(req);
  if (cached) return cached;
  const body = (await req.json()) as Record<string, unknown>;
  bodyCache.set(req, body);
  return body;
}

export function apiError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export function badRequest(message: string) {
  return apiError(message, 400);
}

export function forbidden(message = "Forbidden") {
  return apiError(message, 403);
}

export function notFound(message = "Not found") {
  return apiError(message, 404);
}

export async function authenticateWebApp(req: Request): Promise<
  { user: UserRecord } | { error: ReturnType<typeof apiError> }
> {
  let initData = req.headers.get("x-telegram-init-data") ?? "";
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
    if (error instanceof WebAppAuthError) {
      return { error: apiError(error.message, 401) } as const;
    }
    throw error;
  }
}

export function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function bool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

export function safeDb() {
  return getDb();
}

const SERVICE_ERROR_MESSAGES: Record<string, string> = {
  INVALID_INPUT: "Некорректные данные",
  INVALID_NAME: "Некорректное название",
  INVALID_TITLE: "Некорректное название",
  INVALID_DESCRIPTION: "Слишком длинное описание",
  INVALID_URL: "Некорректная ссылка",
  INVALID_TIME: "Некорректное время",
  INVALID_SCHEDULE: "Проверьте расписание",
  PAST_TIME: "Нельзя выбрать прошедшее время",
  FRIEND_NOT_CONFIRMED: "Этот пользователь не является вашим другом",
  NOT_FOUND: "Не найдено",
  FORBIDDEN: "Недостаточно прав",
  DEFAULT_LIST: "Список по умолчанию нельзя удалить",
  NOT_FRIEND: "Доступ можно дать только другу",
};

/** Convert service-level error codes into a stable API response. */
export function serviceError(error: unknown) {
  if (error instanceof Error && "code" in error) {
    const code = String((error as { code: unknown }).code);
    const status =
      code === "NOT_FOUND"
        ? 404
        : code === "FORBIDDEN" || code === "NOT_FRIEND"
          ? 403
          : 400;
    return apiError(SERVICE_ERROR_MESSAGES[code] ?? code, status);
  }
  console.error("web app api failed", error);
  return apiError("Внутренняя ошибка", 500);
}

export function intArray(value: unknown, min: number, max: number): number[] | null {
  if (!Array.isArray(value)) return null;
  const numbers = value.map((item) => (typeof item === "number" ? item : Number(item)));
  if (numbers.some((n) => !Number.isInteger(n) || n < min || n > max)) return null;
  return [...new Set(numbers)].sort((a, b) => a - b);
}

export function isoDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

export function localTime(value: unknown): string | null {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  return value;
}
