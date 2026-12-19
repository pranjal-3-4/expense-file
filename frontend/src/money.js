const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

export function rupeesToPaise(value) {
  const text = String(value ?? "").trim();
  if (!/^\d+(\.\d{0,2})?$/.test(text)) return null;
  const [whole, decimal = ""] = text.split(".");
  const paise = BigInt(whole) * 100n + BigInt((decimal + "00").slice(0, 2));
  return paise <= MAX_SAFE ? Number(paise) : null;
}

export function formatMoney(paise = 0) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(paise || 0) / 100);
}

export function formatDate(date) {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" })
    .format(new Date(`${date}T00:00:00`));
}

export function getExpensePreview({ amount, taxPercent, taxOn, splitMethod, people }) {
  const basePaise = rupeesToPaise(amount);
  if (basePaise === null) return null;

  const enteredTax = taxOn ? Number(taxPercent || 0) : 0;
  if (!Number.isFinite(enteredTax) || enteredTax < 0 || enteredTax > 100) return null;
  const basisPoints = Math.round(enteredTax * 100);
  if (Math.abs(enteredTax * 100 - basisPoints) > 0.000001) return null;
  const taxPaise = Number((BigInt(basePaise) * BigInt(basisPoints) + 5_000n) / 10_000n);
  const totalPaise = basePaise + taxPaise;

  const splitPeople = people.filter((person) => person.shareUnits > 0);
  if (splitPeople.length === 0) return { basePaise, taxPaise, totalPaise, shares: [] };
  if (splitPeople.some((person) => !Number.isSafeInteger(person.shareUnits))) {
    return { basePaise, taxPaise, totalPaise, shares: [] };
  }

  const totalUnits = splitPeople.reduce((sum, person) => sum + person.shareUnits, 0);
  if (!Number.isSafeInteger(totalUnits)) return { basePaise, taxPaise, totalPaise, shares: [] };
  const divisor = BigInt(totalUnits);
  const shares = splitPeople.map((person, index) => {
    const units = splitMethod === "equal" ? 1 : person.shareUnits;
    const numerator = BigInt(totalPaise) * BigInt(units);
    return {
      id: person.id,
      name: person.name,
      amountPaise: Number(numerator / divisor),
      remainder: numerator % divisor,
      index,
    };
  });
  let leftover = totalPaise - shares.reduce((sum, share) => sum + share.amountPaise, 0);
  const sorted = [...shares].sort((a, b) => a.remainder === b.remainder
    ? a.index - b.index
    : a.remainder > b.remainder ? -1 : 1);
  for (let index = 0; index < leftover; index += 1) sorted[index].amountPaise += 1;

  return { basePaise, taxPaise, totalPaise, shares };
}

export function todayLocal() {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
}
