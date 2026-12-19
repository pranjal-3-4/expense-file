import { useState } from "react";
import { api } from "./api.js";
import { formatDate, formatMoney, rupeesToPaise, todayLocal } from "./money.js";

export default function SettlementPanel({ tripId, people, repayments, settlement, busy, setError, onRefresh }) {
  const nameById = new Map(people.map((person) => [person.id, person.displayName]));
  const balances = settlement?.balances ?? [];
  const transfers = settlement?.suggestedTransfers ?? [];

  return (
    <section className="page-stack settlement-panel">
      <div className="section-heading"><h3>People owe you money!</h3><p>Record repayments here; no money moves through the app.</p></div>
      {balances.length === 0 ? <div className="empty-paper"><h3>Nothing to settle yet.</h3><p>Add an expense first.</p></div> : (
        <div className="balance-paper paper-card">
          {balances.map((balance) => {
            const settled = balance.netPaise === 0;
            return <div className="balance-row" key={balance.participantId}>
              <span>{nameById.get(balance.participantId) || "Person"}</span>
              <span className={`balance-amount ${settled ? "" : balance.netPaise > 0 ? "balance-positive" : "balance-negative"}`}>
                {settled ? "Settled" : balance.netPaise > 0 ? `Gets back ${formatMoney(balance.netPaise)}` : `To pay ${formatMoney(-balance.netPaise)}`}
              </span>
            </div>;
          })}
        </div>
      )}

      {transfers.length > 0 && <div className="page-stack transfer-list">
        <h4>Suggested repayments</h4>
        {transfers.map((transfer) => <TransferCard key={`${transfer.fromId}-${transfer.toId}`} transfer={transfer} nameById={nameById} tripId={tripId} busy={busy} setError={setError} onRefresh={onRefresh} />)}
      </div>}

      {transfers.length === 0 && balances.length > 0 && <div className="empty-paper"><h3>All settled.</h3></div>}

      {repayments.length > 0 && <div className="page-stack repayment-history">
        <h4>Payment history</h4>
        {repayments.map((payment) => <article className="repayment-row paper-card" key={payment.id}>
          <div><strong>{nameById.get(payment.fromId) || "Person"}</strong> paid <strong>{nameById.get(payment.toId) || "Person"}</strong><p>{formatDate(payment.date)}</p></div>
          <div className="expense-actions"><b>{formatMoney(payment.amountPaise)}</b><button className="button button-small danger-button" onClick={async () => {
            if (!window.confirm("Remove this repayment from the history?")) return;
            setError("");
            try { await api.deleteRepayment(tripId, payment.id); await onRefresh(); }
            catch (error) { setError(error.message); }
          }}>Undo</button></div>
        </article>)}
      </div>}
    </section>
  );
}

function TransferCard({ transfer, nameById, tripId, busy, setError, onRefresh }) {
  const [amount, setAmount] = useState("");
  const enteredPaise = amount === "" ? transfer.amountPaise : rupeesToPaise(amount);
  const disabled = busy || enteredPaise === null || enteredPaise <= 0 || enteredPaise > transfer.amountPaise;

  async function recordPayment() {
    setError("");
    try {
      await api.addRepayment(tripId, {
        fromId: transfer.fromId,
        toId: transfer.toId,
        amountPaise: enteredPaise,
        date: todayLocal(),
      });
      setAmount("");
      await onRefresh();
    } catch (error) { setError(error.message); }
  }

  return (
    <article className="transfer-row paper-card">
      <div className="transfer-copy"><strong>{nameById.get(transfer.fromId) || "Person"}</strong><span>pays</span><strong>{nameById.get(transfer.toId) || "Person"}</strong><b>{formatMoney(transfer.amountPaise)}</b></div>
      <div className="transfer-action">
        <label><span className="visually-hidden">Payment amount</span><input inputMode="decimal" type="number" min="0.01" max={(transfer.amountPaise / 100).toFixed(2)} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Full amount" /></label>
        <button className="button button-primary button-small" disabled={disabled} onClick={recordPayment}>{amount ? "Record part" : "Record full"}</button>
      </div>
    </article>
  );
}
