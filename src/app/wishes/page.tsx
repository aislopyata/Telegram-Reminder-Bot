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
import type { WishState } from "@/lib/webapp/types";

export default function WishesPage() {
  const { data, error, loading, authed, run } = useWebAppResource<WishState>("/api/wishes");
  const [newListName, setNewListName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const list = data?.list;
  const isOwner = list?.role === "OWNER";

  const request = async (urlPath: string, init?: RequestInit) => {
    setSaving(true);
    try {
      await run<WishState>(urlPath, init);
    } finally {
      setSaving(false);
    }
  };

  const selectList = async (listId: string) => {
    setEditingItemId(null);
    setRenameDraft(null);
    await request(`/api/wishes?listId=${encodeURIComponent(listId)}`);
  };

  const createList = async () => {
    if (!newListName.trim()) return;
    await request("/api/wishes", {
      method: "POST",
      body: JSON.stringify({ action: "createList", name: newListName.trim() }),
    });
    setNewListName("");
  };

  const submitItem = async () => {
    if (!list || !title.trim()) return;
    const editing = Boolean(editingItemId);
    await request("/api/wishes", {
      method: editing ? "PATCH" : "POST",
      body: JSON.stringify({
        action: editing ? "updateItem" : "addItem",
        listId: list.id,
        ...(editing ? { itemId: editingItemId } : {}),
        title: title.trim(),
        description: description.trim() || null,
        url: url.trim() || null,
      }),
    });
    setTitle("");
    setDescription("");
    setUrl("");
    setEditingItemId(null);
  };

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!list) return;
    setBusy(`${action}:${extra.itemId ?? extra.friendId ?? ""}`);
    try {
      await request("/api/wishes", {
        method: "DELETE",
        body: JSON.stringify({ action, listId: list.id, ...extra }),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <AppShell title="Списки желаний" subtitle="Мечты, ссылки и доступ для друзей">
      {!authed ? (
        <TelegramGate />
      ) : (
        <>
          {error && <ErrorBox>{error}</ErrorBox>}
          {loading && !data ? (
            <Loading />
          ) : data ? (
            <>
              <Panel title="Списки">
                <div className="flex flex-wrap gap-2">
                  {data.lists.map((item) => (
                    <Button
                      key={item.id}
                      variant={item.id === data.selectedListId ? "primary" : "ghost"}
                      className="max-w-[220px] truncate rounded-full px-3 py-1.5 text-xs"
                      onClick={() => void selectList(item.id)}
                    >
                      {item.name}
                      {item.role !== "OWNER" ? ` · ${item.ownerName}` : ""}
                    </Button>
                  ))}
                </div>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={newListName}
                    onChange={(event) => setNewListName(event.target.value)}
                    placeholder="Новый список желаний"
                    maxLength={100}
                    className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-black px-3 py-2 text-sm outline-none focus:border-yellow-400"
                  />
                  <Button disabled={saving} onClick={() => void createList()}>Создать</Button>
                </div>
              </Panel>

              {list ? (
                <>
                  {isOwner && (
                    <Panel title="Название списка">
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          value={renameDraft ?? list.name}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          maxLength={100}
                          className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-black px-3 py-2 text-sm outline-none focus:border-yellow-400"
                        />
                        <Button
                          disabled={saving || !renameDraft?.trim()}
                          onClick={() =>
                            void request("/api/wishes", {
                              method: "PATCH",
                              body: JSON.stringify({ action: "renameList", listId: list.id, name: renameDraft?.trim() }),
                            }).then(() => setRenameDraft(null))
                          }
                        >
                          Переименовать
                        </Button>
                        {!list.isDefault && (
                          <IconButton label="Удалить список" variant="danger" onClick={() => void act("deleteList")}>
                            ×
                          </IconButton>
                        )}
                      </div>
                    </Panel>
                  )}

                  {isOwner && (
                    <Panel title={editingItemId ? "Изменение желания" : "Новое желание"}>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <FieldInput label="Название" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
                        </div>
                        <FieldInput label="Описание" value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />
                        <FieldInput label="Ссылка" value={url} maxLength={500} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" />
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button disabled={saving || !title.trim()} onClick={() => void submitItem()}>
                          {editingItemId ? "Сохранить" : "Добавить"}
                        </Button>
                        {editingItemId && (
                          <Button variant="ghost" onClick={() => { setEditingItemId(null); setTitle(""); setDescription(""); setUrl(""); }}>
                            Отмена
                          </Button>
                        )}
                      </div>
                    </Panel>
                  )}

                  <Panel title="Желания" hint={`Роль: ${list.role}`}>
                    {data.items.length === 0 ? (
                      <Empty>В списке пока пусто.</Empty>
                    ) : (
                      <div className="space-y-2">
                        {data.items.map((item) => (
                          <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800 p-3">
                            <div className="min-w-0">
                              <p className="text-sm text-zinc-100">
                                {item.url ? (
                                  <a href={item.url} target="_blank" rel="noreferrer" className="text-yellow-300 hover:underline">
                                    {item.title}
                                  </a>
                                ) : (
                                  item.title
                                )}
                              </p>
                              {item.description && <p className="mt-0.5 text-xs text-zinc-500">{item.description}</p>}
                            </div>
                            {isOwner && (
                              <div className="flex shrink-0 gap-2">
                                <IconButton
                                  label="Изменить желание"
                                  onClick={() => {
                                    setEditingItemId(item.id);
                                    setTitle(item.title);
                                    setDescription(item.description ?? "");
                                    setUrl(item.url ?? "");
                                  }}
                                >
                                  ✎
                                </IconButton>
                                <IconButton label="Удалить желание" variant="danger" onClick={() => void act("deleteItem", { itemId: item.id })}>
                                  ×
                                </IconButton>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </Panel>

                  {isOwner && (
                    <Panel title="Доступ друзьям">
                      {data.friends.length === 0 ? (
                        <Empty>Сначала добавьте друзей в разделе «Друзья».</Empty>
                      ) : (
                        <div className="space-y-2">
                          {data.friends.map((friend) => {
                            const shared = data.shares.some((item) => item.id === friend.id);
                            return (
                              <div key={friend.id} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 px-3 py-2">
                                <span className="truncate text-sm text-zinc-200">
                                  {friend.firstName}
                                  {friend.telegramUsername ? <span className="text-zinc-500"> @{friend.telegramUsername}</span> : null}
                                </span>
                                <Button
                                  variant={shared ? "danger" : "secondary"}
                                  disabled={saving || busy === `unshare:${friend.id}`}
                                  className="px-3 py-1 text-xs"
                                  onClick={() =>
                                    shared
                                      ? void act("unshare", { friendId: friend.id })
                                      : void request("/api/wishes", {
                                          method: "POST",
                                          body: JSON.stringify({ action: "share", listId: list.id, friendId: friend.id }),
                                        })
                                  }
                                >
                                  {shared ? "Убрать" : "Поделиться"}
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </Panel>
                  )}
                </>
              ) : (
                <Empty>Создайте первый список.</Empty>
              )}
            </>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
