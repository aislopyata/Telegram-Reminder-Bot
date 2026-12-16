import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { UserRecord } from "@/lib/services/users";
import { listFriends } from "@/lib/services/friends";
import {
  addTodoItem,
  createTodoList,
  deleteTodoItem,
  deleteTodoList,
  disableTodoListReminder,
  getTodoListReminderSettings,
  listTodoItems,
  listTodoListsForUser,
  listTodoShares,
  renameTodoList,
  setTodoItemCompleted,
  setTodoListReminder,
  shareTodoList,
  unshareTodoList,
  updateTodoItem,
  type TodoList,
} from "@/lib/services/todoLists";
import {
  authenticateWebApp,
  badRequest,
  bool,
  localTime,
  notFound,
  readJsonBody,
  serviceError,
  str,
} from "@/lib/api/webAppApi";
import type { TodoState } from "@/lib/webapp/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function listDto(list: TodoList) {
  return {
    id: list.id,
    ownerUserId: list.ownerUserId,
    ownerName: list.ownerName,
    name: list.name,
    isDefault: list.isDefault,
    role: list.role,
  };
}

async function todoState(user: UserRecord, requestedListId?: string | null): Promise<TodoState> {
  const db = getDb();
  const { own, shared } = await listTodoListsForUser(db, user.id);
  const lists = [...own, ...shared];
  const selected =
    requestedListId && lists.some((list) => list.id === requestedListId)
      ? requestedListId
      : own[0]?.id ?? lists[0]?.id ?? null;
  const detail = selected ? await listTodoItems(db, selected, user.id) : null;
  const list = detail?.list ?? null;
  const isOwner = list?.role === "OWNER";
  const [reminder, shares, friends] = await Promise.all([
    isOwner && list ? getTodoListReminderSettings(db, list.id, user.id) : Promise.resolve(null),
    isOwner && list ? listTodoShares(db, list.id, user.id) : Promise.resolve([]),
    listFriends(db, user.id),
  ]);
  return {
    lists: lists.map(listDto),
    selectedListId: selected,
    list: list ? listDto(list) : null,
    items: (detail?.items ?? []).map((item) => ({
      id: item.id,
      listId: item.listId,
      title: item.title,
      description: item.description,
      url: item.url,
      isCompleted: item.isCompleted,
    })),
    shares: shares.map((share) => ({
      id: share.userId,
      firstName: share.firstName,
      telegramUsername: share.telegramUsername,
      permission: share.permission,
    })),
    friends: friends.map((friend) => ({
      id: friend.id,
      firstName: friend.firstName,
      telegramUsername: friend.telegramUsername,
    })),
    reminder: reminder
      ? { enabled: reminder.enabled, reminderTime: reminder.reminderTime }
      : null,
  };
}

export async function GET(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  const listId = new URL(req.url).searchParams.get("listId");
  try {
    return NextResponse.json(await todoState(auth.user, listId));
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
  const action = str(body.action) || "createList";
  const db = getDb();
  try {
    if (action === "createList") {
      const created = await createTodoList(db, auth.user.id, str(body.name));
      return NextResponse.json(await todoState(auth.user, created.id));
    }
    const listId = str(body.listId);
    if (!listId) return badRequest("Нужен listId");
    if (action === "addItem") {
      await addTodoItem(db, listId, auth.user.id, {
        title: str(body.title),
        description: str(body.description) || null,
        url: str(body.url) || null,
      });
    } else if (action === "setReminder") {
      const time = localTime(body.time);
      if (!time) return badRequest("Некорректное время");
      await setTodoListReminder(db, listId, auth.user.id, time);
    } else if (action === "share") {
      const friendId = str(body.friendId);
      const permission = body.permission === "EDIT" ? "EDIT" : "READ";
      if (!friendId) return badRequest("Нужен friendId");
      const result = await shareTodoList(db, listId, auth.user.id, friendId, permission);
      if (result === "not_friend") return badRequest("Доступ можно дать только другу");
      if (result === "not_found") return notFound("Список не найден");
    } else {
      return badRequest("Неизвестное действие");
    }
    return NextResponse.json(await todoState(auth.user, listId));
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
  const action = str(body.action);
  const listId = str(body.listId);
  if (!listId) return badRequest("Нужен listId");
  const db = getDb();
  try {
    if (action === "setCompleted") {
      const itemId = str(body.itemId);
      const completed = bool(body.completed);
      if (!itemId || completed === null) return badRequest("Нужны itemId и completed");
      await setTodoItemCompleted(db, listId, itemId, auth.user.id, completed);
    } else if (action === "updateItem") {
      const itemId = str(body.itemId);
      if (!itemId) return badRequest("Нужен itemId");
      await updateTodoItem(db, listId, itemId, auth.user.id, {
        title: str(body.title),
        description: str(body.description) || null,
        url: str(body.url) || null,
      });
    } else if (action === "renameList") {
      await renameTodoList(db, listId, auth.user.id, str(body.name));
    } else {
      return badRequest("Неизвестное действие");
    }
    return NextResponse.json(await todoState(auth.user, listId));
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
  const action = str(body.action);
  const listId = str(body.listId);
  if (!listId) return badRequest("Нужен listId");
  const db = getDb();
  try {
    if (action === "deleteList") {
      const result = await deleteTodoList(db, listId, auth.user.id);
      if (result === "not_found") return notFound("Список не найден");
      if (result === "default") return badRequest("Список по умолчанию нельзя удалить");
      return NextResponse.json(await todoState(auth.user, null));
    }
    if (action === "deleteItem") {
      const itemId = str(body.itemId);
      if (!itemId) return badRequest("Нужен itemId");
      await deleteTodoItem(db, listId, itemId, auth.user.id);
    } else if (action === "disableReminder") {
      await disableTodoListReminder(db, listId, auth.user.id);
    } else if (action === "unshare") {
      const friendId = str(body.friendId);
      if (!friendId) return badRequest("Нужен friendId");
      await unshareTodoList(db, listId, auth.user.id, friendId);
    } else {
      return badRequest("Неизвестное действие");
    }
    return NextResponse.json(await todoState(auth.user, listId));
  } catch (error) {
    return serviceError(error);
  }
}
