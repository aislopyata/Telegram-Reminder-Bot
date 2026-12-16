"use client";

import { useState } from "react";
import { AppShell } from "@/components/webapp/AppShell";
import {
  Button,
  Empty,
  ErrorBox,
  FieldInput,
  IconButton,
  Loading,
  Panel,
  TelegramGate,
} from "@/components/webapp/ui";
import { useWebAppResource } from "@/lib/webapp/useWebAppResource";
import type { FriendsState } from "@/lib/webapp/types";

export default function FriendsPage() {
  const { data, error, loading, authed, run } = useWebAppResource<FriendsState>("/api/friends");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const request = async (url: string, init?: RequestInit) => {
    setSaving(true);
    try {
      await run<FriendsState>(url, init);
    } finally {
      setSaving(false);
    }
  };

  const add = async () => {
    if (!username.trim()) return;
    await request("/api/friends", {
      method: "POST",
      body: JSON.stringify({ action: "add", username: username.trim().replace(/^@/, "") }),
    });
    setUsername("");
  };

  const act = async (action: "accept" | "reject" | "remove", key: string, body: Record<string, unknown>) => {
    setBusy(`${action}:${key}`);
    try {
      await request("/api/friends", {
        method: action === "remove" ? "DELETE" : "POST",
        body: JSON.stringify({ action, ...body }),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <AppShell title="Друзья" subtitle="Запросы, общие списки и доступы">
      {!authed ? (
        <TelegramGate />
      ) : (
        <>
          {error && <ErrorBox>{error}</ErrorBox>}
          {loading && !data ? (
            <Loading />
          ) : data ? (
            <>
              {data.notice && (
                <p className="rounded-xl border border-yellow-400/30 bg-yellow-400/10 p-3 text-sm text-yellow-200">
                  {data.notice}
                </p>
              )}

              <Panel title="Добавить друга">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <FieldInput
                    label="Username в Telegram"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="username без @"
                    maxLength={64}
                  />
                  <Button disabled={saving || !username.trim()} onClick={() => void add()} className="self-end">
                    Отправить запрос
                  </Button>
                </div>
              </Panel>

              <Panel title="Входящие запросы">
                {data.incoming.length === 0 ? (
                  <Empty>Входящих запросов нет.</Empty>
                ) : (
                  <div className="space-y-2">
                    {data.incoming.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 p-3">
                        <span className="truncate text-sm text-zinc-100">{item.requesterFirstName}</span>
                        <div className="flex shrink-0 gap-2">
                          <Button disabled={saving} className="px-3 py-1 text-xs" onClick={() => void act("accept", item.id, { requestId: item.id })}>
                            Принять
                          </Button>
                          <Button variant="ghost" disabled={saving} className="px-3 py-1 text-xs" onClick={() => void act("reject", item.id, { requestId: item.id })}>
                            Отклонить
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel title="Мои друзья" hint={`Всего: ${data.friends.length}`}>
                {data.friends.length === 0 ? (
                  <Empty>Друзей пока нет.</Empty>
                ) : (
                  <div className="space-y-2">
                    {data.friends.map((friend) => (
                      <div key={friend.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 p-3">
                        <span className="truncate text-sm text-zinc-100">
                          {friend.firstName}
                          {friend.telegramUsername ? <span className="text-zinc-500"> @{friend.telegramUsername}</span> : null}
                        </span>
                        <IconButton
                          label={`Удалить друга ${friend.firstName}`}
                          variant="danger"
                          disabled={busy === `remove:${friend.id}`}
                          onClick={() => void act("remove", friend.id, { friendId: friend.id })}
                        >
                          ×
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
