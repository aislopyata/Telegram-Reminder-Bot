"use client";

import { useState } from "react";
import { AppShell } from "@/components/webapp/AppShell";
import { Button, ErrorBox, FieldInput, Loading, Panel, TelegramGate } from "@/components/webapp/ui";
import { COMMON_TIME_ZONES } from "@/lib/time";
import { useWebAppResource } from "@/lib/webapp/useWebAppResource";
import type { MeState } from "@/lib/webapp/types";

export default function SettingsPage() {
  const { data, error, loading, authed, run } = useWebAppResource<MeState>("/api/me");
  const [draftZone, setDraftZone] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const zone = draftZone ?? data?.user.timeZone ?? "UTC";

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await run<MeState>("/api/me", {
        method: "PATCH",
        body: JSON.stringify({ timeZone: zone }),
      });
      setDraftZone(null);
      setNotice("Часовой пояс сохранён");
    } catch {
      // error is shown by the resource hook
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Настройки" subtitle="Профиль и часовой пояс">
      {!authed ? (
        <TelegramGate />
      ) : (
        <>
          {error && <ErrorBox>{error}</ErrorBox>}
          {notice && <p className="text-sm text-yellow-300">{notice}</p>}
          {loading && !data ? (
            <Loading />
          ) : data ? (
            <>
              <Panel title="Профиль">
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-zinc-500">Имя</dt>
                    <dd className="text-zinc-200">{data.user.firstName}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-zinc-500">Telegram</dt>
                    <dd className="text-zinc-200">
                      {data.user.telegramUsername ? `@${data.user.telegramUsername}` : "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-zinc-500">Часовой пояс подтверждён</dt>
                    <dd className={data.user.timezoneConfirmed ? "text-yellow-300" : "text-zinc-400"}>
                      {data.user.timezoneConfirmed ? "да" : "нет"}
                    </dd>
                  </div>
                </dl>
              </Panel>

              <Panel title="Часовой пояс" hint="Используется для напоминаний и привычек">
                <FieldInput
                  label="IANA-название (например, Europe/Moscow)"
                  list="common-time-zones"
                  value={zone}
                  onChange={(event) => setDraftZone(event.target.value)}
                  maxLength={64}
                />
                <datalist id="common-time-zones">
                  {COMMON_TIME_ZONES.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
                <div className="mt-3 flex flex-wrap gap-2">
                  {COMMON_TIME_ZONES.slice(0, 6).map((item) => (
                    <Button
                      key={item}
                      type="button"
                      variant={zone === item ? "primary" : "ghost"}
                      className="rounded-full px-2.5 py-1 text-[11px]"
                      onClick={() => setDraftZone(item)}
                    >
                      {item}
                    </Button>
                  ))}
                </div>
                <Button type="button" className="mt-4 w-full" disabled={saving} onClick={() => void save()}>
                  {saving ? "Сохраняем…" : "Сохранить"}
                </Button>
              </Panel>
            </>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
