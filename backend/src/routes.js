import { Router } from "express";
import { calculateBalances, minimumTransfers, validateExpenseInput } from "./money.js";
import { requireUser } from "./supabase.js";

const router = Router();
router.use(requireUser);

router.get("/trips", async (request, response, next) => {
  try {
    const { data, error } = await request.database
      .from("trips").select("*").eq("owner_id", request.user.id).order("created_at", { ascending: false });
    if (error) throw error;
    response.json(data.map(toTrip));
  } catch (error) { next(error); }
});

router.post("/trips", async (request, response, next) => {
  try {
    const name = requiredText(request.body.name, "Trip name");
    const { data, error } = await request.database.from("trips").insert({
      owner_id: request.user.id,
      name,
      start_date: optionalDate(request.body.startDate),
      end_date: optionalDate(request.body.endDate),
    }).select("*").single();
    if (error) throw error;
    response.status(201).json(toTrip(data));
  } catch (error) { next(error); }
});

router.patch("/trips/:tripId", async (request, response, next) => {
  try {
    const updates = {};
    if (request.body.name !== undefined) updates.name = requiredText(request.body.name, "Trip name");
    if (request.body.startDate !== undefined) updates.start_date = optionalDate(request.body.startDate);
    if (request.body.endDate !== undefined) updates.end_date = optionalDate(request.body.endDate);
    if (Object.keys(updates).length === 0) throw new InputError("Provide a trip field to update.");
    const { data, error } = await request.database.from("trips").update(updates)
      .eq("id", request.params.tripId).eq("owner_id", request.user.id).select("*").maybeSingle();
    if (error) throw error;
    if (!data) return response.status(404).json({ error: "Trip not found." });
    response.json(toTrip(data));
  } catch (error) { next(error); }
});

router.delete("/trips/:tripId", async (request, response, next) => {
  try {
    const { data, error } = await request.database.from("trips").delete()
      .eq("id", request.params.tripId).eq("owner_id", request.user.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return response.status(404).json({ error: "Trip not found." });
    response.status(204).end();
  } catch (error) { next(error); }
});

router.get("/trips/:tripId/participants", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const { data, error } = await request.database.from("participants").select("*")
      .eq("trip_id", request.params.tripId).order("created_at");
    if (error) throw error;
    response.json(data.map(toParticipant));
  } catch (error) { next(error); }
});

router.post("/trips/:tripId/participants", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const displayName = requiredText(request.body.displayName, "Person's name");
    const { data, error } = await request.database.from("participants")
      .insert({ trip_id: request.params.tripId, display_name: displayName }).select("*").single();
    if (error) throw error;
    response.status(201).json(toParticipant(data));
  } catch (error) { next(error); }
});

router.patch("/trips/:tripId/participants/:participantId", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const displayName = requiredText(request.body.displayName, "Person's name");
    const { data, error } = await request.database.from("participants")
      .update({ display_name: displayName }).eq("trip_id", request.params.tripId)
      .eq("id", request.params.participantId).select("*").maybeSingle();
    if (error) throw error;
    if (!data) return response.status(404).json({ error: "Person not found." });
    response.json(toParticipant(data));
  } catch (error) { next(error); }
});

router.delete("/trips/:tripId/participants/:participantId", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const { data, error } = await request.database.from("participants").delete()
      .eq("trip_id", request.params.tripId).eq("id", request.params.participantId)
      .select("id").maybeSingle();
    if (error) {
      if (error.code === "23503") throw new InputError("This person is in an expense or repayment. Remove those records first.", 409);
      throw error;
    }
    if (!data) return response.status(404).json({ error: "Person not found." });
    response.status(204).end();
  } catch (error) { next(error); }
});

router.get("/trips/:tripId/expenses", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const { data, error } = await request.database.from("expenses")
      .select("*, expense_splits(participant_id, share_units, amount_paise)")
      .eq("trip_id", request.params.tripId).order("expense_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    response.json(data.map(toExpense));
  } catch (error) { next(error); }
});

router.post("/trips/:tripId/expenses", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const expense = parseExpenseInput(request.body);
    await requireParticipants(request.database, request.params.tripId,
      [expense.payerId, ...expense.splits.map((split) => split.participantId)]);
    response.status(201).json(await persistExpense(request.database, request.params.tripId, null, expense));
  } catch (error) { next(error); }
});

router.patch("/trips/:tripId/expenses/:expenseId", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const expense = parseExpenseInput(request.body);
    await requireParticipants(request.database, request.params.tripId,
      [expense.payerId, ...expense.splits.map((split) => split.participantId)]);
    response.json(await persistExpense(request.database, request.params.tripId, request.params.expenseId, expense));
  } catch (error) { next(error); }
});

router.delete("/trips/:tripId/expenses/:expenseId", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const { data, error } = await request.database.from("expenses").delete()
      .eq("trip_id", request.params.tripId).eq("id", request.params.expenseId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return response.status(404).json({ error: "Expense not found." });
    response.status(204).end();
  } catch (error) { next(error); }
});

router.get("/trips/:tripId/repayments", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const { data, error } = await request.database.from("repayments").select("*")
      .eq("trip_id", request.params.tripId).order("paid_on", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    response.json(data.map(toRepayment));
  } catch (error) { next(error); }
});

router.post("/trips/:tripId/repayments", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const body = request.body ?? {};
    const amountPaise = Number(body.amountPaise);
    const fromId = requiredText(body.fromId, "Person who paid");
    const toId = requiredText(body.toId, "Person who received payment");
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) throw new InputError("Repayment must be a positive number of paise.");
    if (fromId === toId) throw new InputError("A person cannot repay themselves.");
    await requireParticipants(request.database, request.params.tripId, [fromId, toId]);
    const history = await loadTripHistory(request.database, request.params.tripId);
    const currentBalances = calculateBalances(history.expenses, history.repayments);
    const fromBalance = currentBalances.find((row) => row.participantId === fromId)?.netPaise ?? 0;
    const toBalance = currentBalances.find((row) => row.participantId === toId)?.netPaise ?? 0;
    if (fromBalance >= 0 || toBalance <= 0 || amountPaise > Math.min(-fromBalance, toBalance)) {
      throw new InputError("That payment is more than the amount currently owed between these balances.");
    }
    const { data, error } = await request.database.from("repayments").insert({
      trip_id: request.params.tripId,
      from_participant_id: fromId,
      to_participant_id: toId,
      amount_paise: amountPaise,
      paid_on: optionalDate(request.body.date),
    }).select("*").single();
    if (error) throw error;
    response.status(201).json(toRepayment(data));
  } catch (error) { next(error); }
});

router.delete("/trips/:tripId/repayments/:repaymentId", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const { data, error } = await request.database.from("repayments").delete()
      .eq("trip_id", request.params.tripId).eq("id", request.params.repaymentId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return response.status(404).json({ error: "Repayment not found." });
    response.status(204).end();
  } catch (error) { next(error); }
});

router.get("/trips/:tripId/settlement", async (request, response, next) => {
  try {
    await requireTrip(request.database, request.params.tripId, request.user.id);
    const history = await loadTripHistory(request.database, request.params.tripId);
    const balanceMap = new Map(calculateBalances(history.expenses, history.repayments)
      .map((row) => [row.participantId, row.netPaise]));
    const balances = history.participants.map((person) => ({
      participantId: person.id,
      netPaise: balanceMap.get(person.id) ?? 0,
    }));
    response.json({ balances, suggestedTransfers: minimumTransfers(balances) });
  } catch (error) { next(error); }
});

async function loadTripHistory(database, tripId) {
  const [participantResult, expenseResult, repaymentResult] = await Promise.all([
    database.from("participants").select("id").eq("trip_id", tripId),
    database.from("expenses").select("*, expense_splits(participant_id, amount_paise)").eq("trip_id", tripId),
    database.from("repayments").select("*").eq("trip_id", tripId),
  ]);
  if (participantResult.error) throw participantResult.error;
  if (expenseResult.error) throw expenseResult.error;
  if (repaymentResult.error) throw repaymentResult.error;
  return {
    participants: participantResult.data,
    expenses: expenseResult.data,
    repayments: repaymentResult.data,
  };
}

async function requireTrip(database, tripId, ownerId) {
  const { data, error } = await database.from("trips").select("id")
    .eq("id", tripId).eq("owner_id", ownerId).maybeSingle();
  if (error) throw error;
  if (!data) throw new InputError("Trip not found.", 404);
}

async function requireParticipants(database, tripId, ids) {
  const uniqueIds = [...new Set(ids)];
  const { data, error } = await database.from("participants").select("id")
    .eq("trip_id", tripId).in("id", uniqueIds);
  if (error) throw error;
  if (data.length !== uniqueIds.length) throw new InputError("Choose people from this trip only.");
}

function requiredText(value, label) {
  const text = String(value ?? "").trim();
  if (!text) throw new InputError(`${label} is required.`);
  if (text.length > 120) throw new InputError(`${label} must be 120 characters or fewer.`);
  return text;
}

function parseExpenseInput(body) {
  try {
    return validateExpenseInput(body ?? {});
  } catch (error) {
    throw new InputError(error.message);
  }
}

function optionalDate(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new InputError("Date must use YYYY-MM-DD format.");
  }
  return value;
}

async function persistExpense(database, tripId, expenseId, expense) {
  const { data: savedId, error: saveError } = await database.rpc("save_expense", {
    p_trip_id: tripId,
    p_expense_id: expenseId,
    p_description: expense.description,
    p_expense_date: expense.date,
    p_payer_id: expense.payerId,
    p_base_amount_paise: expense.baseAmountPaise,
    p_tax_percent: expense.taxPercent,
    p_tax_amount_paise: expense.taxAmountPaise,
    p_total_amount_paise: expense.totalAmountPaise,
    p_split_method: expense.splitMethod,
    p_splits: expense.splits.map((split) => ({
      participant_id: split.participantId,
      share_units: split.shareUnits,
      amount_paise: split.amountPaise,
    })),
  });
  if (saveError) throw saveError;

  const { data, error } = await database.from("expenses")
    .select("*, expense_splits(participant_id, share_units, amount_paise)")
    .eq("trip_id", tripId).eq("id", savedId).single();
  if (error) throw error;
  return toExpense(data);
}

function toTrip(row) {
  return { id: row.id, name: row.name, startDate: row.start_date, endDate: row.end_date, createdAt: row.created_at };
}

function toParticipant(row) {
  return { id: row.id, tripId: row.trip_id, displayName: row.display_name, createdAt: row.created_at };
}

function toExpense(row) {
  return {
    id: row.id,
    tripId: row.trip_id,
    description: row.description,
    date: row.expense_date,
    payerId: row.payer_id,
    baseAmountPaise: Number(row.base_amount_paise),
    taxPercent: Number(row.tax_percent),
    taxAmountPaise: Number(row.tax_amount_paise),
    totalAmountPaise: Number(row.total_amount_paise),
    splitMethod: row.split_method,
    splits: (row.expense_splits ?? []).map((split) => ({
      participantId: split.participant_id,
      shareUnits: Number(split.share_units),
      amountPaise: Number(split.amount_paise),
    })),
    createdAt: row.created_at,
  };
}

function toRepayment(row) {
  return {
    id: row.id,
    tripId: row.trip_id,
    fromId: row.from_participant_id,
    toId: row.to_participant_id,
    amountPaise: Number(row.amount_paise),
    date: row.paid_on,
    createdAt: row.created_at,
  };
}

export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export default router;
