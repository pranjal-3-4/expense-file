import { useMemo, useState } from "react";
import { formatMoney, getExpensePreview, rupeesToPaise, todayLocal } from "./money.js";

export default function ExpenseForm({ people, initial, busy, onSave, onCancel }) {
  const [description, setDescription] = useState(initial?.description ?? "");
  const [date, setDate] = useState(initial?.date ?? todayLocal());
  const [payerId, setPayerId] = useState(initial?.payerId ?? "");
  const [amount, setAmount] = useState(initial ? String((initial.baseAmountPaise / 100).toFixed(2)) : "");
  const [taxOn, setTaxOn] = useState(Boolean(initial?.taxPercent));
  const [taxPercent, setTaxPercent] = useState(initial?.taxPercent ? String(initial.taxPercent) : "");
  const [splitMethod, setSplitMethod] = useState(initial?.splitMethod ?? "equal");
  const [selectedIds, setSelectedIds] = useState(() => new Set(initial?.splits?.map((split) => split.participantId) ?? (initial ? [] : people.map((person) => person.id))));
  const [shareUnits, setShareUnits] = useState(() => Object.fromEntries((initial?.splits ?? []).map((split) => [split.participantId, String(split.shareUnits)])));
  const [formError, setFormError] = useState("");

  const previewPeople = useMemo(() => people.map((person) => ({
    id: person.id,
    name: person.displayName,
    shareUnits: splitMethod === "equal"
      ? selectedIds.has(person.id) ? 1 : 0
      : Number(shareUnits[person.id]) || 0,
  })), [people, splitMethod, selectedIds, shareUnits]);
  const preview = useMemo(() => getExpensePreview({ amount, taxPercent, taxOn, splitMethod, people: previewPeople }), [amount, taxPercent, taxOn, splitMethod, previewPeople]);

  function togglePerson(id) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const baseAmountPaise = rupeesToPaise(amount);
    const parsedTax = taxOn ? Number(taxPercent) : 0;
    if (!description.trim()) return setFormError("Add a short description.");
    if (!payerId) return setFormError("Choose who paid.");
    if (!baseAmountPaise || baseAmountPaise <= 0) return setFormError("Enter an amount in rupees, such as 450 or 450.50.");
    if (!Number.isFinite(parsedTax) || parsedTax < 0 || parsedTax > 100 || Math.round(parsedTax * 100) !== parsedTax * 100) {
      return setFormError("Enter a tax percentage from 0 to 100, using up to two decimal places.");
    }

    let splits;
    if (splitMethod === "equal") {
      splits = [...selectedIds].map((participantId) => ({ participantId, shareUnits: 1 }));
    } else {
      splits = people.map((person) => ({ participantId: person.id, shareUnits: Number(shareUnits[person.id]) || 0 }))
        .filter((split) => split.shareUnits > 0);
    }
    if (splits.length === 0) return setFormError("Choose at least one person in the split.");
    if (splits.some((split) => !Number.isSafeInteger(split.shareUnits) || split.shareUnits > 1_000_000)) {
      return setFormError("Share ratios must be whole numbers from 1 to 1,000,000.");
    }

    await onSave({
      description: description.trim(),
      date: date || null,
      payerId,
      baseAmountPaise,
      taxPercent: parsedTax,
      splitMethod,
      splits,
    });
  }

  return (
    <form className="paper-panel form-stack expense-form" onSubmit={submit}>
      <div className="form-heading"><h3>{initial ? "Edit expense" : "Add expense"}</h3><p>Use this for any shared cost.</p></div>
      <div className="form-two-columns">
        <label>Description<input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={120} placeholder="What was it for?" required /></label>
        <label>Date <span className="optional">(optional)</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      </div>
      <label>Paid by<select value={payerId} onChange={(event) => setPayerId(event.target.value)} required><option value="">Choose a person</option>{people.map((person) => <option key={person.id} value={person.id}>{person.displayName}</option>)}</select></label>
      <div className="amount-tax-row">
        <label>Amount before tax (₹)<input inputMode="decimal" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" required /></label>
        <label className="check-label"><input type="checkbox" checked={taxOn} onChange={(event) => setTaxOn(event.target.checked)} /> Add tax</label>
        {taxOn && <label>Tax percentage<input type="number" min="0" max="100" step="0.01" value={taxPercent} onChange={(event) => setTaxPercent(event.target.value)} placeholder="0" /></label>}
      </div>
      <fieldset className="split-picker">
        <legend>How should it be split?</legend>
        <div className="split-options">
          <button type="button" className={`split-option ${splitMethod === "equal" ? "is-selected" : ""}`} aria-pressed={splitMethod === "equal"} onClick={() => setSplitMethod("equal")}>
            <strong>Equal split</strong><span>Same amount each</span>
          </button>
          <button type="button" className={`split-option ${splitMethod === "shares" ? "is-selected" : ""}`} aria-pressed={splitMethod === "shares"} onClick={() => setSplitMethod("shares")}>
            <strong>Split by shares</strong><span>Set a ratio for each person</span>
          </button>
        </div>
      </fieldset>

      {splitMethod === "equal" ? (
        <fieldset className="participant-picker"><legend>Included people</legend>
          <div className="participant-options">{people.map((person) => <label className="choice-chip" key={person.id}>
            <input type="checkbox" checked={selectedIds.has(person.id)} onChange={() => togglePerson(person.id)} />{person.displayName}
          </label>)}</div>
        </fieldset>
      ) : (
        <fieldset className="participant-picker"><legend>Share ratio</legend><p className="form-note">Enter a whole number for each person. Leave blank to leave them out.</p>
          <div className="ratio-list">{people.map((person) => <label className="ratio-row" key={person.id}>
            <span>{person.displayName}</span><input type="number" min="0" max="1000000" step="1" value={shareUnits[person.id] ?? ""} onChange={(event) => setShareUnits((current) => ({ ...current, [person.id]: event.target.value }))} placeholder="—" aria-label={`Share ratio for ${person.displayName}`} />
            <b>{formatMoney(preview?.shares.find((share) => share.id === person.id)?.amountPaise ?? 0)}</b>
          </label>)}</div>
        </fieldset>
      )}

      <div className="receipt-totals">
        <div><span>Before tax</span><b>{formatMoney(preview?.basePaise ?? 0)}</b></div>
        {taxOn && <div><span>Tax{taxPercent ? ` (${taxPercent}%)` : ""}</span><b>{formatMoney(preview?.taxPaise ?? 0)}</b></div>}
        <div className="receipt-total"><span>Total</span><b>{formatMoney(preview?.totalPaise ?? 0)}</b></div>
        {preview?.shares.map((share) => <div key={share.id}><span>{share.name}</span><b>{formatMoney(share.amountPaise)}</b></div>)}
      </div>
      {formError && <p className="notice notice-error" role="alert">{formError}</p>}
      <div className="button-row"><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : initial ? "Save expense" : "Add expense"}</button><button className="button" type="button" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
