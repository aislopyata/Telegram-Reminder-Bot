import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { UserRecord } from "@/lib/services/users";
import {
  acceptFriendRequest,
  listFriends,
  listIncomingRequests,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
} from "@/lib/services/friends";
import {
  authenticateWebApp,
  badRequest,
  readJsonBody,
  serviceError,
  str,
} from "@/lib/api/webAppApi";
import type { FriendsState } from "@/lib/webapp/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function friendsState(user: UserRecord, notice: string | null = null): Promise<FriendsState> {
  const db = getDb();
  const [friends, incoming] = await Promise.all([
    listFriends(db, user.id),
    listIncomingRequests(db, user.id),
  ]);
  return {
    friends: friends.map((friend) => ({
      id: friend.id,
      firstName: friend.firstName,
      telegramUsername: friend.telegramUsername,
    })),
    incoming: incoming.map((request) => ({
      id: request.id,
      requesterId: request.requesterId,
      requesterFirstName: request.requester.firstName,
      createdAt: request.createdAt.toISOString(),
    })),
    notice,
  };
}

export async function GET(req: Request) {
  const auth = await authenticateWebApp(req);
  if ("error" in auth) return auth.error;
  try {
    return NextResponse.json(await friendsState(auth.user));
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
  const action = str(body.action);
  const db = getDb();
  try {
    if (action === "add") {
      const username = str(body.username);
      if (!username) return badRequest("Введите username");
      const result = await sendFriendRequest(db, auth.user.id, username);
      const notices: Record<string, string> = {
        sent: "Запрос отправлен",
        not_found: "Пользователь не найден",
        self: "Нельзя добавить себя",
        already_friends: "Вы уже друзья",
        already_pending: "Запрос уже отправлен",
        incoming_pending: "Входящий запрос уже есть — примите его",
      };
      return NextResponse.json(await friendsState(auth.user, notices[result.status] ?? "Готово"));
    }
    if (action === "accept") {
      const requestId = str(body.requestId);
      if (!requestId) return badRequest("Нужен requestId");
      const result = await acceptFriendRequest(db, requestId, auth.user.id);
      if (result.status !== "accepted") {
        return NextResponse.json(
          await friendsState(auth.user, result.status === "gone" ? "Запрос больше не активен" : "Запрос не найден"),
        );
      }
      return NextResponse.json(await friendsState(auth.user, `Вы теперь друзья с ${result.requester.firstName}`));
    }
    return badRequest("Неизвестное действие");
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
  const db = getDb();
  try {
    if (action === "reject") {
      const requestId = str(body.requestId);
      if (!requestId) return badRequest("Нужен requestId");
      const result = await rejectFriendRequest(db, requestId, auth.user.id);
      return NextResponse.json(
        await friendsState(auth.user, result.status === "rejected" ? "Запрос отклонён" : "Запрос больше не активен"),
      );
    }
    if (action === "remove") {
      const friendId = str(body.friendId);
      if (!friendId) return badRequest("Нужен friendId");
      const result = await removeFriend(db, auth.user.id, friendId);
      if (result.status === "not_friends") return badRequest("Дружеская связь не найдена");
      const sharedCount = result.notices.length;
      return NextResponse.json(
        await friendsState(
          auth.user,
          `Друг удалён. Доступы к спискам и трекеру отозваны${sharedCount ? `, общие напоминания отключены (${sharedCount})` : ""}.`,
        ),
      );
    }
    return badRequest("Неизвестное действие");
  } catch (error) {
    return serviceError(error);
  }
}
