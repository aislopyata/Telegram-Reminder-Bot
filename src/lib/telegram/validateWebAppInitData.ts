import { createHmac } from "node:crypto";

/**
 * Validate Telegram WebApp initData signature.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function validateWebAppInitData(
  initData: string,
  botToken: string,
): boolean {
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) return false;

    const pairs: [string, string][] = [];
    params.forEach((value, key) => {
      if (key !== "hash") pairs.push([key, value]);
    });
    pairs.sort(([a], [b]) => a.localeCompare(b));
    const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join("\n");

    const secretKey = createHmac("sha256", "WebAppData")
      .update(botToken)
      .digest();
    const calculated = createHmac("sha256", secretKey)
      .update(dataCheckString)
      .digest("hex");

    return calculated === hash;
  } catch {
    return false;
  }
}

export type ParsedTelegramWebAppUser = {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
};

export function parseTelegramWebAppUser(
  initData: string,
): ParsedTelegramWebAppUser | null {
  const params = new URLSearchParams(initData);
  const raw = params.get("user");
  if (!raw) return null;
  try {
    const user = JSON.parse(raw) as {
      id?: unknown;
      username?: unknown;
      first_name?: unknown;
      last_name?: unknown;
    };
    if (typeof user.id !== "number" || !Number.isFinite(user.id)) return null;
    const out: ParsedTelegramWebAppUser = { id: user.id };
    if (typeof user.username === "string" && user.username.length > 0) {
      out.username = user.username;
    }
    if (typeof user.first_name === "string" && user.first_name.length > 0) {
      out.first_name = user.first_name;
    }
    if (typeof user.last_name === "string" && user.last_name.length > 0) {
      out.last_name = user.last_name;
    }
    return out;
  } catch {
    return null;
  }
}
