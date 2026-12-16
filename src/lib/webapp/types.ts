export type FriendDto = {
  id: string;
  firstName: string;
  telegramUsername: string | null;
};

export type MeState = {
  user: FriendDto & { timeZone: string | null; timezoneConfirmed: boolean };
  zone: string;
};

export type ReminderDto = {
  id: string;
  text: string;
  type: "ONCE" | "RECURRING";
  recurrenceType: "WEEKLY" | "MONTHLY" | null;
  scheduledAtUtc: string | null;
  localTime: string | null;
  timeZone: string;
  recurrenceDays: number[];
  nextRunAtUtc: string | null;
  status: string;
  friend: FriendDto | null;
};

export type RemindersState = {
  items: ReminderDto[];
  page: number;
  total: number;
  totalPages: number;
  friends: FriendDto[];
  zone: string;
};

export type HabitStatsDto = {
  id: string;
  name: string;
  createdDate: string;
  weekCompleted: number;
  weekEligible: number;
  weekRate: number;
  totalCompleted: number;
  totalEligible: number;
  totalRate: number;
};

export type HabitsState = {
  date: string;
  zone: string;
  habits: Array<{ id: string; name: string; completed: boolean }>;
  stats: {
    zone: string;
    today: string;
    weekStart: string;
    weekEnd: string;
    habits: HabitStatsDto[];
  };
  reminder: {
    enabled: boolean;
    reminderTime: string | null;
    lastNotifiedDate: string | null;
  };
};

export type TodoListDto = {
  id: string;
  ownerUserId: string;
  ownerName: string;
  name: string;
  isDefault: boolean;
  role: "OWNER" | "READ" | "EDIT";
};

export type TodoItemDto = {
  id: string;
  listId: string;
  title: string;
  description: string | null;
  url: string | null;
  isCompleted: boolean;
};

export type ShareDto = FriendDto & { permission?: "READ" | "EDIT" };

export type TodoState = {
  lists: TodoListDto[];
  selectedListId: string | null;
  list: TodoListDto | null;
  items: TodoItemDto[];
  shares: ShareDto[];
  friends: FriendDto[];
  reminder: {
    enabled: boolean;
    reminderTime: string | null;
  } | null;
};

export type WishItemDto = {
  id: string;
  listId: string;
  title: string;
  description: string | null;
  url: string | null;
};

export type WishState = {
  lists: TodoListDto[];
  selectedListId: string | null;
  list: TodoListDto | null;
  items: WishItemDto[];
  shares: FriendDto[];
  friends: FriendDto[];
};

export type FriendRequestDto = {
  id: string;
  requesterId: string;
  requesterFirstName: string;
  createdAt: string;
};

export type FriendsState = {
  friends: FriendDto[];
  incoming: FriendRequestDto[];
  notice: string | null;
};
