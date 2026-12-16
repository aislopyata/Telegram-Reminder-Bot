import { NextResponse } from "next/server";
import {
  authenticate,
  badRequest,
  financeState,
  parseAmountCents,
  readJsonBody,
  requireAccessibleTracker,
  validDate,
  validMonth,
} from "@/lib/api/financeApi";
import { getDb } from "@/lib/db";
import { createExpense, deleteExpense } from "@/lib/services/finance";
import { notFound } from "@/lib/api/financeApi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return badRequest("Invalid JSON body");
  }
  const trackerId = body.trackerId;
  const month = validMonth(typeof body.month === "string" ? body.month : null);
  if (!month) return badRequest("month must be YYYY-MM");
  if (!validDate(body.spentOn, month)) return badRequest("spentOn must be a valid date within the selected month");
  const amountCents = parseAmountCents(body.amount);
  if (amountCents === null) return badRequest("amount must be a positive number with up to 2 decimals");
  const categoryName = typeof body.category === "string" ? body.category.trim() : "";
  if (!categoryName || categoryName.length > 80) return badRequest("category is required (max 80 chars)");
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : null;
  if (typeof trackerId !== "string" || !trackerId) return badRequest("trackerId is required");

  const access = await requireAccessibleTracker(trackerId, auth.user.id);
  if ("error" in access) return access.error;

  try {
    const expense = await createExpense(getDb(), {
      trackerId,
      categoryName,
      amountCents,
      description,
      spentOn: body.spentOn,
      createdByUserId: auth.user.id,
    });
    return NextResponse.json({
      expense: {
        id: expense.id,
        category: expense.categoryName,
        amount: expense.amountCents / 100,
        description: expense.description,
        spentOn: expense.spentOn,
        createdByUserId: expense.createdByUserId,
      },
    }, { status: 201 });
  } catch (error) {
    console.error("finance expense create failed", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await authenticate(req);
  if ("error" in auth) return auth.error;
  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return badRequest("Invalid JSON body");
  }
  const trackerId = typeof body.trackerId === "string" ? body.trackerId : "";
  const expenseId = typeof body.expenseId === "string" ? body.expenseId : "";
  if (!trackerId || !expenseId) return badRequest("trackerId and expenseId are required");
  const access = await requireAccessibleTracker(trackerId, auth.user.id);
  if ("error" in access) return access.error;

  const deleted = await deleteExpense(getDb(), trackerId, expenseId, auth.user.id);
  if (!deleted) return notFound("Expense not found or you cannot delete it");
  const month = validMonth(typeof body.month === "string" ? body.month : null) ?? new Date().toISOString().slice(0, 7);
  return NextResponse.json(await financeState(auth.user, month, trackerId));
}
