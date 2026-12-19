const MAX_PAISE = Number.MAX_SAFE_INTEGER;

export function validateExpenseInput(input) {
  const description = String(input.description ?? "").trim();
  if (!description) throw new Error("Enter an expense description.");

  const baseAmountPaise = Number(input.baseAmountPaise);
  if (!Number.isSafeInteger(baseAmountPaise) || baseAmountPaise <= 0) {
    throw new Error("Amount must be a positive whole number of paise.");
  }

  const enteredTaxPercent = Number(input.taxPercent ?? 0);
  if (!Number.isFinite(enteredTaxPercent) || enteredTaxPercent < 0 || enteredTaxPercent > 100) {
    throw new Error("Tax percentage must be between 0 and 100.");
  }
  const taxBasisPoints = Math.round(enteredTaxPercent * 100);
  if (Math.abs(enteredTaxPercent * 100 - taxBasisPoints) > 0.000001) {
    throw new Error("Tax percentage can have up to two decimal places.");
  }
  const taxPercent = taxBasisPoints / 100;

  const payerId = String(input.payerId ?? "").trim();
  if (!payerId) throw new Error("Choose who paid for the expense.");

  const splitMethod = input.splitMethod;
  if (splitMethod !== "equal" && splitMethod !== "shares") {
    throw new Error("Split method must be equal or shares.");
  }

  if (!Array.isArray(input.splits) || input.splits.length === 0) {
    throw new Error("Choose at least one person to share the expense.");
  }

  const seenIds = new Set();
  const splits = input.splits.map((row) => {
    const participantId = String(row.participantId ?? "").trim();
    const shareUnits = splitMethod === "equal" ? 1 : Number(row.shareUnits);
    if (!participantId || seenIds.has(participantId)) {
      throw new Error("Each selected person must have one unique ID.");
    }
    if (!Number.isSafeInteger(shareUnits) || shareUnits <= 0 || shareUnits > 1_000_000) {
      throw new Error("Each share must be a whole number from 1 to 1,000,000.");
    }
    seenIds.add(participantId);
    return { participantId, shareUnits };
  });

  const taxPaise = Number((BigInt(baseAmountPaise) * BigInt(taxBasisPoints) + 5_000n) / 10_000n);
  const totalAmountPaise = baseAmountPaise + taxPaise;
  if (!Number.isSafeInteger(totalAmountPaise) || totalAmountPaise > MAX_PAISE) {
    throw new Error("The total is too large to calculate safely.");
  }

  return {
    description,
    baseAmountPaise,
    taxPercent,
    taxAmountPaise: taxPaise,
    totalAmountPaise,
    payerId,
    splitMethod,
    splits: divideByShares(totalAmountPaise, splits),
    date: validDate(input.date),
  };
}

function divideByShares(totalAmountPaise, people) {
  const totalUnits = people.reduce((sum, person) => sum + person.shareUnits, 0);
  if (!Number.isSafeInteger(totalUnits)) throw new Error("The total share count is too large.");
  const denominator = BigInt(totalUnits);
  const rows = people.map((person, index) => {
    const numerator = BigInt(totalAmountPaise) * BigInt(person.shareUnits);
    return {
      participantId: person.participantId,
      shareUnits: person.shareUnits,
      amountPaise: Number(numerator / denominator),
      remainder: numerator % denominator,
      index,
    };
  });
  let leftover = totalAmountPaise - rows.reduce((sum, row) => sum + row.amountPaise, 0);
  const remainderOrder = [...rows].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
  for (let index = 0; index < leftover; index += 1) remainderOrder[index].amountPaise += 1;

  return rows.map(({ participantId, shareUnits, amountPaise }) => ({
    participantId,
    shareUnits,
    amountPaise,
  }));
}

function validDate(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Date must use YYYY-MM-DD format.");
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error("Enter a valid calendar date.");
  }
  return value;
}

export function calculateBalances(expenses, repayments) {
  const balances = new Map();
  const add = (id, amount) => balances.set(id, (balances.get(id) ?? 0) + amount);

  for (const expense of expenses) {
    add(expense.payer_id, Number(expense.total_amount_paise));
    for (const share of expense.expense_splits) {
      add(share.participant_id, -Number(share.amount_paise));
    }
  }

  for (const payment of repayments) {
    const amount = Number(payment.amount_paise);
    add(payment.from_participant_id, amount);
    add(payment.to_participant_id, -amount);
  }

  return [...balances.entries()].map(([participantId, netPaise]) => ({
    participantId,
    netPaise,
  }));
}

export function minimumTransfers(balanceRows) {
  const participants = balanceRows
    .filter((row) => row.netPaise !== 0)
    .map((row) => ({ participantId: row.participantId, netPaise: row.netPaise }));
  const total = participants.reduce((sum, row) => sum + row.netPaise, 0);
  if (total !== 0) throw new Error("Balances must add up to zero.");
  return findBestTransfers(participants, new Map());
}

function findBestTransfers(rows, memo) {
  const firstDebtor = rows.findIndex((row) => row.netPaise < 0);
  if (firstDebtor === -1) return [];

  const key = rows.map((row) => row.netPaise).join(",");
  if (memo.has(key)) return memo.get(key);

  const debtor = rows[firstDebtor];
  const triedCredits = new Set();
  let best = null;

  for (let index = 0; index < rows.length; index += 1) {
    const creditor = rows[index];
    if (creditor.netPaise <= 0 || triedCredits.has(creditor.netPaise)) continue;
    triedCredits.add(creditor.netPaise);

    const amountPaise = Math.min(-debtor.netPaise, creditor.netPaise);
    const next = rows.map((row) => ({ ...row }));
    next[firstDebtor].netPaise += amountPaise;
    next[index].netPaise -= amountPaise;

    const remainder = findBestTransfers(next, memo);
    const candidate = [
      { fromId: debtor.participantId, toId: creditor.participantId, amountPaise },
      ...remainder,
    ];
    if (!best || candidate.length < best.length) best = candidate;
    if (best.length === 1) break;
  }

  memo.set(key, best ?? []);
  return best ?? [];
}
