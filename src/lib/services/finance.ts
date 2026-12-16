import type { Db } from "@/lib/db";

export type FinanceTracker = {
  id: string;
  ownerUserId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type FinanceCategory = {
  id: string;
  trackerId: string;
  name: string;
  createdAt: Date;
};

export type FinanceExpense = {
  id: string;
  trackerId: string;
  categoryId: string;
  categoryName: string;
  amountCents: number;
  description: string | null;
  spentOn: string; // YYYY-MM-DD
  createdByUserId: string;
  createdAt: Date;
};

export type FinanceSummaryItem = {
  categoryId: string;
  categoryName: string;
  totalCents: number;
};

function normalizeCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, 80);
}

export async function getOrCreateTrackerForOwner(db: Db, ownerUserId: string): Promise<FinanceTracker> {
  const existing = await db.query<{ id: string; owner_user_id: string; created_at: Date; updated_at: Date }>(
    `SELECT id::text, owner_user_id::text, created_at, updated_at FROM finance_trackers WHERE owner_user_id = $1 LIMIT 1`,
    [ownerUserId],
  );
  if (existing.rows[0]) {
    const r = existing.rows[0];
    return { id: r.id, ownerUserId: r.owner_user_id, createdAt: r.created_at, updatedAt: r.updated_at };
  }
  const inserted = await db.query<{ id: string; owner_user_id: string; created_at: Date; updated_at: Date }>(
    `INSERT INTO finance_trackers (owner_user_id, created_at, updated_at)
     VALUES ($1, now(), now())
     ON CONFLICT (owner_user_id) DO UPDATE SET owner_user_id = EXCLUDED.owner_user_id
     RETURNING id::text, owner_user_id::text, created_at, updated_at`,
    [ownerUserId],
  );
  const r = inserted.rows[0]!;
  return { id: r.id, ownerUserId: r.owner_user_id, createdAt: r.created_at, updatedAt: r.updated_at };
}

export async function canAccessTracker(db: Db, trackerId: string, userId: string): Promise<{ ok: boolean; isOwner: boolean }> {
  const owner = await db.query<{ owner_user_id: string }>(
    `SELECT owner_user_id::text FROM finance_trackers WHERE id = $1 LIMIT 1`,
    [trackerId],
  );
  if (!owner.rows[0]) return { ok: false, isOwner: false };
  if (owner.rows[0].owner_user_id === userId) return { ok: true, isOwner: true };
  const share = await db.query<{ id: string }>(
    `SELECT id FROM finance_tracker_shares WHERE tracker_id = $1 AND shared_with_user_id = $2 LIMIT 1`,
    [trackerId, userId],
  );
  return { ok: (share.rowCount ?? 0) > 0, isOwner: false };
}

export type AccessibleTracker = {
  trackerId: string;
  ownerUserId: string;
  ownerFirstName: string;
  ownerUsername: string | null;
  isOwner: boolean;
};

export async function listAccessibleTrackers(db: Db, userId: string): Promise<AccessibleTracker[]> {
  const own = await db.query<{ id: string; owner_user_id: string; first_name: string; telegram_username: string | null }>(
    `SELECT t.id::text, t.owner_user_id::text, u.first_name, u.telegram_username
     FROM finance_trackers t
     JOIN users u ON u.id = t.owner_user_id
     WHERE t.owner_user_id = $1 LIMIT 1`,
    [userId],
  );
  const shared = await db.query<{ tracker_id: string; owner_user_id: string; first_name: string; telegram_username: string | null }>(
    `SELECT s.tracker_id::text, t.owner_user_id::text, u.first_name, u.telegram_username
     FROM finance_tracker_shares s
     JOIN finance_trackers t ON t.id = s.tracker_id
     JOIN users u ON u.id = t.owner_user_id
     WHERE s.shared_with_user_id = $1
     ORDER BY u.first_name ASC`,
    [userId],
  );
  const result: AccessibleTracker[] = [];
  if (own.rows[0]) {
    const r = own.rows[0];
    result.push({
      trackerId: r.id,
      ownerUserId: r.owner_user_id,
      ownerFirstName: r.first_name,
      ownerUsername: r.telegram_username,
      isOwner: true,
    });
  }
  for (const r of shared.rows) {
    result.push({
      trackerId: r.tracker_id,
      ownerUserId: r.owner_user_id,
      ownerFirstName: r.first_name,
      ownerUsername: r.telegram_username,
      isOwner: false,
    });
  }
  return result;
}

export async function listCategories(db: Db, trackerId: string): Promise<FinanceCategory[]> {
  const res = await db.query<{ id: string; tracker_id: string; name: string; created_at: Date }>(
    `SELECT id, tracker_id, name, created_at FROM finance_categories WHERE tracker_id = $1 ORDER BY name ASC`,
    [trackerId],
  );
  return res.rows.map((r) => ({ id: r.id, trackerId: r.tracker_id, name: r.name, createdAt: r.created_at }));
}

export async function ensureCategory(db: Db, trackerId: string, name: string): Promise<FinanceCategory> {
  const norm = normalizeCategoryName(name);
  if (!norm) throw new Error("Category name is required");
  const existing = await db.query<{ id: string; tracker_id: string; name: string; created_at: Date }>(
    `SELECT id::text, tracker_id::text, name, created_at FROM finance_categories WHERE tracker_id = $1 AND lower(name) = lower($2) LIMIT 1`,
    [trackerId, norm],
  );
  if (existing.rows[0]) {
    const r = existing.rows[0];
    return { id: r.id, trackerId: r.tracker_id, name: r.name, createdAt: r.created_at };
  }
  const inserted = await db.query<{ id: string; tracker_id: string; name: string; created_at: Date }>(
    `INSERT INTO finance_categories (tracker_id, name, created_at) VALUES ($1, $2, now())
     ON CONFLICT (tracker_id, name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id::text, tracker_id::text, name, created_at`,
    [trackerId, norm],
  );
  const r = inserted.rows[0]!;
  return { id: r.id, trackerId: r.tracker_id, name: r.name, createdAt: r.created_at };
}

export async function listExpensesByMonth(db: Db, trackerId: string, yearMonth: string): Promise<FinanceExpense[]> {
  // yearMonth format: YYYY-MM
  const res = await db.query<{
    id: string; tracker_id: string; category_id: string; category_name: string;
    amount_cents: string | number; description: string | null; spent_on: string;
    created_by_user_id: string; created_at: Date;
  }>(
    `SELECT e.id::text, e.tracker_id::text, e.category_id::text, c.name as category_name,
            e.amount_cents, e.description, to_char(e.spent_on, 'YYYY-MM-DD') as spent_on,
            e.created_by_user_id, e.created_at
     FROM finance_expenses e
     JOIN finance_categories c ON c.id = e.category_id
     WHERE e.tracker_id = $1
       AND to_char(e.spent_on, 'YYYY-MM') = $2
     ORDER BY e.amount_cents DESC, e.spent_on DESC, e.created_at DESC`,
    [trackerId, yearMonth],
  );
  return res.rows.map((r) => ({
    id: r.id,
    trackerId: r.tracker_id,
    categoryId: r.category_id,
    categoryName: r.category_name,
    amountCents: typeof r.amount_cents === "string" ? Number(r.amount_cents) : r.amount_cents,
    description: r.description,
    spentOn: r.spent_on,
    createdByUserId: r.created_by_user_id,
    createdAt: r.created_at,
  }));
}

export async function createExpense(
  db: Db,
  params: { trackerId: string; categoryName: string; amountCents: number; description?: string | null; spentOn: string; createdByUserId: string },
): Promise<FinanceExpense> {
  const cat = await ensureCategory(db, params.trackerId, params.categoryName);
  const res = await db.query<{
    id: string; tracker_id: string; category_id: string;
    amount_cents: string | number; description: string | null; spent_on: string;
    created_by_user_id: string; created_at: Date;
  }>(
    `INSERT INTO finance_expenses (tracker_id, category_id, amount_cents, description, spent_on, created_by_user_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, now())
     RETURNING id::text, tracker_id::text, category_id::text, amount_cents, description, to_char(spent_on, 'YYYY-MM-DD') as spent_on, created_by_user_id::text, created_at`,
    [params.trackerId, cat.id, params.amountCents, params.description ?? null, params.spentOn, params.createdByUserId],
  );
  const r = res.rows[0]!;
  return {
    id: r.id,
    trackerId: r.tracker_id,
    categoryId: r.category_id,
    categoryName: cat.name,
    amountCents: typeof r.amount_cents === "string" ? Number(r.amount_cents) : r.amount_cents,
    description: r.description,
    spentOn: r.spent_on,
    createdByUserId: r.created_by_user_id,
    createdAt: r.created_at,
  };
}

export async function getSummaryByMonth(db: Db, trackerId: string, yearMonth: string): Promise<FinanceSummaryItem[]> {
  const res = await db.query<{ category_id: string; category_name: string; total_cents: string | number }>(
    `SELECT e.category_id::text, c.name as category_name, SUM(e.amount_cents) as total_cents
     FROM finance_expenses e
     JOIN finance_categories c ON c.id = e.category_id
     WHERE e.tracker_id = $1 AND to_char(e.spent_on, 'YYYY-MM') = $2
     GROUP BY e.category_id, c.name
     ORDER BY total_cents DESC`,
    [trackerId, yearMonth],
  );
  return res.rows.map((r) => ({
    categoryId: r.category_id,
    categoryName: r.category_name,
    totalCents: typeof r.total_cents === "string" ? Number(r.total_cents) : Number(r.total_cents),
  }));
}

/** Delete an expense when the user owns the tracker or created the expense. */
export async function deleteExpense(
  db: Db,
  trackerId: string,
  expenseId: string,
  userId: string,
): Promise<boolean> {
  const access = await canAccessTracker(db, trackerId, userId);
  if (!access.ok) return false;
  const deleted = await db.query(
    `DELETE FROM finance_expenses e
     WHERE e.id = $1 AND e.tracker_id = $2
       AND (
         e.created_by_user_id = $3
         OR EXISTS (
           SELECT 1 FROM finance_trackers t
           WHERE t.id = $2 AND t.owner_user_id = $3
         )
       )`,
    [expenseId, trackerId, userId],
  );
  return (deleted.rowCount ?? 0) > 0;
}

export type TrackerShareInfo = {
  userId: string;
  firstName: string;
  telegramUsername: string | null;
};

export async function listTrackerShares(db: Db, trackerId: string): Promise<TrackerShareInfo[]> {
  const res = await db.query<{ shared_with_user_id: string; first_name: string; telegram_username: string | null }>(
    `SELECT s.shared_with_user_id::text, u.first_name, u.telegram_username
     FROM finance_tracker_shares s
     JOIN users u ON u.id = s.shared_with_user_id
     WHERE s.tracker_id = $1
     ORDER BY u.first_name ASC`,
    [trackerId],
  );
  return res.rows.map((r) => ({
    userId: r.shared_with_user_id,
    firstName: r.first_name,
    telegramUsername: r.telegram_username,
  }));
}

export async function addTrackerShare(db: Db, trackerId: string, sharedWithUserId: string): Promise<void> {
  await db.query(
    `INSERT INTO finance_tracker_shares (tracker_id, shared_with_user_id, created_at)
     VALUES ($1, $2, now())
     ON CONFLICT (tracker_id, shared_with_user_id) DO NOTHING`,
    [trackerId, sharedWithUserId],
  );
}

export async function removeTrackerShare(db: Db, trackerId: string, sharedWithUserId: string): Promise<void> {
  await db.query(
    `DELETE FROM finance_tracker_shares WHERE tracker_id = $1 AND shared_with_user_id = $2`,
    [trackerId, sharedWithUserId],
  );
}
