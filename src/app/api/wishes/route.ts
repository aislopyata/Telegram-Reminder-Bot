import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { UserRecord } from "@/lib/services/users";
import { listFriends } from "@/lib/services/friends";
import {
  addWishItem,
  createWishList,
  deleteWishItem,
  deleteWishList,
  listWishItems,
  listWishListsForUser,
  listWishShares,
  renameWishList,
  shareWishList,
  unshareWishList,
  updateWishItem,
  type WishList,
} from "@/lib/services/wishLists";
import { badRequest, notFound, readJsonBody, serviceError, str, authenticateWebApp } from "@/lib/api/webAppApi";
import type { WishState } from "@/lib/webapp/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function listDto(list: WishList) {
  return {
    id: list.id,
    ownerUserId: list.ownerUserId,
    ownerName: list.ownerName,
    name: list.name,
    isDefault: list.isDefault,
    role: list.role,
  };
}

async function wishState(user: UserRecord, requestedListId?: string | null): Promise<WishState> {
  const db = getDb();
  const { own, shared } = await listWishListsForUser(db, user.id);
  const lists = [...own, ...shared];
  const selected =
    requestedListId && lists.some((list) => list.id === requestedListId)
      ? requestedListId
      : own[0]?.id ?? lists[0]?.id ?? null;
  const detail = selected ? await listWishItems(db, selected, user.id) : null;
  const list = detail?.list ?? null;
  const isOwner = list?.role === "OWNER";
  const [shares, friends] = await Promise.all([
    isOwner && list ? listWishShares(db, list.id, user.id) : Promise.resolve([]),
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
    })),
    shares: shares.map((share) => ({
      id: share.userId,
      firstName: share.firstName,
      telegramUsername: share.telegramUsername,
    })),
    friends: friends.map((friend) => ({
      id: friend.id,
      firstName: friend.firstName,
      telegramUsername: friend.telegramUsername,
    })),
  };
}

export async function GET(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  const listId = new URL(req.url).searchParams.get("listId");
  try {
    return NextResponse.json(await wishState(auth.user, listId));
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
      const created = await createWishList(db, auth.user.id, str(body.name));
      return NextResponse.json(await wishState(auth.user, created.id));
    }
    const listId = str(body.listId);
    if (!listId) return badRequest("Нужен listId");
    if (action === "addItem") {
      await addWishItem(db, listId, auth.user.id, {
        title: str(body.title),
        description: str(body.description) || null,
        url: str(body.url) || null,
      });
    } else if (action === "share") {
      const friendId = str(body.friendId);
      if (!friendId) return badRequest("Нужен friendId");
      const result = await shareWishList(db, listId, auth.user.id, friendId);
      if (result === "not_friend") return badRequest("Доступ можно дать только другу");
      if (result === "not_found") return notFound("Список не найден");
    } else {
      return badRequest("Неизвестное действие");
    }
    return NextResponse.json(await wishState(auth.user, listId));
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
    if (action === "updateItem") {
      const itemId = str(body.itemId);
      if (!itemId) return badRequest("Нужен itemId");
      await updateWishItem(db, listId, itemId, auth.user.id, {
        title: str(body.title),
        description: str(body.description) || null,
        url: str(body.url) || null,
      });
    } else if (action === "renameList") {
      await renameWishList(db, listId, auth.user.id, str(body.name));
    } else {
      return badRequest("Неизвестное действие");
    }
    return NextResponse.json(await wishState(auth.user, listId));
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
      const result = await deleteWishList(db, listId, auth.user.id);
      if (result === "not_found") return notFound("Список не найден");
      if (result === "default") return badRequest("Список по умолчанию нельзя удалить");
      return NextResponse.json(await wishState(auth.user, null));
    }
    if (action === "deleteItem") {
      const itemId = str(body.itemId);
      if (!itemId) return badRequest("Нужен itemId");
      await deleteWishItem(db, listId, itemId, auth.user.id);
    } else if (action === "unshare") {
      const friendId = str(body.friendId);
      if (!friendId) return badRequest("Нужен friendId");
      await unshareWishList(db, listId, auth.user.id, friendId);
    } else {
      return badRequest("Неизвестное действие");
    }
    return NextResponse.json(await wishState(auth.user, listId));
  } catch (error) {
    return serviceError(error);
  }
}
