import { getEnv } from "@/lib/env";
import { getDb } from "@/lib/db";
import { upsertUser, type UserRecord } from "@/lib/services/users";
import {
  parseTelegramWebAppUser,
  validateWebAppInitData,
} from "./validateWebAppInitData";

export class WebAppAuthError extends Error {}

/** Validate initData and return the matching local user record. */
export async function resolveWebAppUser(initData: string): Promise<UserRecord> {
  if (typeof initData !== "string" || initData.length === 0) {
    throw new WebAppAuthError("initData is required");
  }
  const token = getEnv().TELEGRAM_BOT_TOKEN;
  if (!validateWebAppInitData(initData, token)) {
    throw new WebAppAuthError("Invalid Telegram WebApp initData");
  }
  const parsed = parseTelegramWebAppUser(initData);
  if (!parsed) {
    throw new WebAppAuthError("Telegram user is missing");
  }
  return upsertUser(getDb(), {
    id: parsed.id,
    first_name: parsed.first_name ?? "Пользователь",
    last_name: parsed.last_name,
    username: parsed.username,
  });
}
