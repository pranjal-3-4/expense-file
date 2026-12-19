import { useEffect, useMemo, useState } from "react";
import AuthScreen from "./AuthScreen.jsx";
import { api } from "./api.js";
import { IconButton, Masthead, PaperCollage, PencilIcon } from "./Brand.jsx";
import ExpenseForm from "./ExpenseForm.jsx";
import PeoplePanel from "./PeoplePanel.jsx";
import SettlementPanel from "./SettlementPanel.jsx";
import { formatDate, formatMoney, todayLocal } from "./money.js";
import { isSupabaseConfigured, supabase } from "./supabase.js";

export default function App() {
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [trips, setTrips] = useState([]);
  const [activeTripId, setActiveTripId] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [accountMessage, setAccountMessage] = useState("");

  useEffect(() => {
    if (!supabase) {
      setCheckingSession(false);
      return undefined;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setCheckingSession(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setError("");
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setTrips([]);
      setActiveTripId(null);
      setWorkspace(null);
      return undefined;
    }
    let alive = true;
    setLoadingTrips(true);
    api.getTrips()
      .then((rows) => { if (alive) setTrips(rows); })
      .catch((requestError) => { if (alive) setError(requestError.message); })
      .finally(() => { if (alive) setLoadingTrips(false); });
    return () => { alive = false; };
  }, [session]);

  const activeTrip = useMemo(() => trips.find((trip) => trip.id === activeTripId) ?? null, [trips, activeTripId]);

  async function run(task) {
    setBusy(true);
    setError("");
    try {
      return await task();
    } catch (taskError) {
      setError(taskError.message || "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function signIn({ email, password }) {
    await run(async () => {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) throw authError;
    });
  }

  async function signUp({ email, password, displayName }) {
    await run(async () => {
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } },
      });
      if (authError) throw authError;
      if (!data.session) setError("Check your email to finish creating the account, then sign in here.");
    });
  }

  async function continueAsGuest() {
    await run(async () => {
      const { error: authError } = await supabase.auth.signInAnonymously();
      if (authError) throw authError;
    });
  }

  async function exitFile() {
    await run(async () => {
      const { error: authError } = await supabase.auth.signOut();
      if (authError) throw authError;
    });
  }

  async function upgradeGuest({ email, password }) {
    const updated = await run(async () => {
      const { data, error: authError } = await supabase.auth.updateUser({ email, password });
      if (authError) throw authError;
      return data.user;
    });
    if (updated) {
      setShowUpgrade(false);
      setAccountMessage("Check your email to finish saving this file. Your guest data stays here while you verify.");
    }
  }

  async function openTrip(tripId) {
    setLoadingWorkspace(true);
    setError("");
    const result = await run(async () => {
      const [people, expenses, repayments, settlement] = await Promise.all([
        api.getPeople(tripId),
        api.getExpenses(tripId),
        api.getRepayments(tripId),
        api.getSettlement(tripId),
      ]);
      return { tripId, people, expenses, repayments, settlement };
    });
    if (result) {
      setWorkspace(result);
      setActiveTripId(tripId);
    }
    setLoadingWorkspace(false);
  }

  async function refreshWorkspace() {
    if (activeTripId) await openTrip(activeTripId);
  }

  async function createTrip(values) {
    const created = await run(() => api.createTrip(values));
    if (!created) return false;
    setTrips((current) => [created, ...current]);
    await openTrip(created.id);
    return true;
  }

  async function saveTripEdit(values) {
    const updated = await run(() => api.updateTrip(activeTripId, values));
    if (!updated) return false;
    setTrips((current) => current.map((trip) => trip.id === updated.id ? updated : trip));
    return true;
  }

  async function deleteTrip() {
    if (!window.confirm("Delete this trip and its expenses?")) return;
    const deleted = await run(async () => {
      await api.deleteTrip(activeTripId);
      return true;
    });
    if (deleted) {
      setTrips((current) => current.filter((trip) => trip.id !== activeTripId));
      setActiveTripId(null);
      setWorkspace(null);
    }
  }

  if (!isSupabaseConfigured) return <SetupScreen />;
  if (checkingSession) return <LoadingScreen label="Opening your file…" />;
  if (!session) {
    return <AuthScreen onSignIn={signIn} onSignUp={signUp} onGuest={continueAsGuest} error={error} busy={busy} />;
  }

  return (
    <main className="app-shell">
      <PaperCollage />
      <div className="app-content">
        <div className="exit-row">
          <span>{session.user.is_anonymous ? "Guest file" : session.user.email}</span>
          {session.user.is_anonymous && <button className="button button-small" onClick={() => { setError(""); setShowUpgrade((value) => !value); }}>Save this file</button>}
          <button className="button button-small exit-button" onClick={exitFile} disabled={busy}>Exit</button>
        </div>
        <Masthead />
        {accountMessage && <div className="notice notice-success app-notice">{accountMessage}<button className="text-button" onClick={() => setAccountMessage("")}>Dismiss</button></div>}
        {showUpgrade && <UpgradeForm busy={busy} onCancel={() => setShowUpgrade(false)} onSave={upgradeGuest} />}
        {error && <div className="notice notice-error app-notice" role="alert">{error}<button className="text-button" onClick={() => setError("")}>Dismiss</button></div>}
        {activeTrip && workspace ? (
          <TripWorkspace
            trip={activeTrip}
            workspace={workspace}
            busy={busy || loadingWorkspace}
            setError={setError}
            onBack={() => { setActiveTripId(null); setWorkspace(null); }}
            onSaveTrip={saveTripEdit}
            onDeleteTrip={deleteTrip}
            onRefresh={refreshWorkspace}
          />
        ) : (
          <TripsPage
            trips={trips}
            busy={busy || loadingTrips || loadingWorkspace}
            onCreate={createTrip}
            onOpen={openTrip}
            onUpdate={async (id, values) => {
              const updated = await run(() => api.updateTrip(id, values));
              if (updated) setTrips((current) => current.map((trip) => trip.id === id ? updated : trip));
              return Boolean(updated);
            }}
            onDelete={async (trip) => {
              if (!window.confirm(`Delete “${trip.name}” and its expenses?`)) return;
              const result = await run(async () => { await api.deleteTrip(trip.id); return true; });
              if (result) setTrips((current) => current.filter((item) => item.id !== trip.id));
            }}
          />
        )}
      </div>
    </main>
  );
}

function TripsPage({ trips, busy, onCreate, onOpen, onUpdate, onDelete }) {
  const [form, setForm] = useState(null);
  const today = todayLocal();
  const upcoming = trips.filter((trip) => trip.startDate && trip.startDate > today && !(trip.endDate && trip.endDate < today));
  const past = trips.filter((trip) => trip.endDate && trip.endDate < today);
  const current = trips.filter((trip) => !upcoming.includes(trip) && !past.includes(trip));

  async function save(values) {
    if (form?.trip) {
      if (await onUpdate(form.trip.id, values)) setForm(null);
    } else {
      if (await onCreate(values)) setForm(null);
    }
  }

  return (
    <section className="page-stack">
      <div className="page-title-row"><h2>Your trips</h2></div>
      {trips.length === 0 && !form && <div className="empty-paper"><h3>No trips yet.</h3><p>Your file starts when you add one.</p></div>}
      {upcoming.length > 0 && <TripGroup title="Upcoming" trips={upcoming} onOpen={onOpen} onEdit={(trip) => setForm({ trip })} onDelete={onDelete} />}
      {current.length > 0 && <TripGroup title="Current" trips={current} onOpen={onOpen} onEdit={(trip) => setForm({ trip })} onDelete={onDelete} />}
      {past.length > 0 && <TripGroup title="Past" trips={past} onOpen={onOpen} onEdit={(trip) => setForm({ trip })} onDelete={onDelete} />}
      {form && <TripForm initial={form.trip} busy={busy} onCancel={() => setForm(null)} onSave={save} />}
      {!form && <div className="new-trip-row"><button className="button button-primary new-trip-button" disabled={busy} onClick={() => setForm({ trip: null })}><span aria-hidden="true">＋</span> New trip</button></div>}
    </section>
  );
}

function TripGroup({ title, trips, onOpen, onEdit, onDelete }) {
  return (
    <section className="trip-group">
      <h3>{title}</h3>
      <div className="trip-grid">
        {trips.map((trip, index) => (
          <article className={`trip-card paper-card card-accent-${index % 4}`} key={trip.id}>
            <button className="trip-open" onClick={() => onOpen(trip.id)}>
              <span className="trip-card-kicker">EXPENSE FILE</span>
              <strong>{trip.name}</strong>
              {(trip.startDate || trip.endDate) && <span className="trip-date">{formatDate(trip.startDate)}{trip.startDate && trip.endDate ? " — " : ""}{!trip.startDate && trip.endDate ? "Ends " : ""}{formatDate(trip.endDate)}</span>}
              <span className="trip-card-foot">Open file <span aria-hidden="true">↗</span></span>
            </button>
            <div className="trip-card-actions">
              <IconButton label="Edit trip name" onClick={() => onEdit(trip)}><PencilIcon /></IconButton>
              <button className="button button-small danger-button" onClick={() => onDelete(trip)}>Delete</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function TripForm({ initial, busy, onCancel, onSave }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStartDate] = useState(initial?.startDate ?? "");
  const [endDate, setEndDate] = useState(initial?.endDate ?? "");
  const [formError, setFormError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (startDate && endDate && endDate < startDate) {
      setFormError("End date must be on or after the start date.");
      return;
    }
    setFormError("");
    await onSave({ name: name.trim(), startDate: startDate || null, endDate: endDate || null });
  }

  return (
    <form className="paper-panel form-stack trip-form" onSubmit={submit}>
      <h3>{initial ? "Edit trip" : "New trip"}</h3>
      <label>Trip name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required /></label>
      <div className="form-two-columns">
        <label>Start date <span className="optional">(optional)</span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label>End date <span className="optional">(optional)</span><input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
      </div>
      {formError && <p className="notice notice-error">{formError}</p>}
      <div className="button-row"><button className="button button-primary" disabled={busy}>{initial ? "Save changes" : "Add trip"}</button><button className="button" type="button" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function TripWorkspace({ trip, workspace, busy, setError, onBack, onSaveTrip, onDeleteTrip, onRefresh }) {
  const [tab, setTab] = useState("Expenses");
  const [editingTrip, setEditingTrip] = useState(false);

  return (
    <section className="workspace page-stack">
      <button className="text-button back-button" onClick={onBack}>← Your trips</button>
      <div className="workspace-heading">
        <div>
          <div className="trip-card-kicker">EXPENSE FILE</div>
          <div className="title-with-icon"><h2>{trip.name}</h2><IconButton label="Edit trip name" onClick={() => setEditingTrip((value) => !value)}><PencilIcon /></IconButton></div>
          {(trip.startDate || trip.endDate) && <p className="trip-date">{formatDate(trip.startDate)}{trip.startDate && trip.endDate ? " — " : ""}{!trip.startDate && trip.endDate ? "Ends " : ""}{formatDate(trip.endDate)}</p>}
        </div>
        <button className="button button-small danger-button" onClick={onDeleteTrip}>Delete trip</button>
      </div>
      {editingTrip && <TripForm initial={trip} busy={busy} onCancel={() => setEditingTrip(false)} onSave={async (values) => { if (await onSaveTrip(values)) setEditingTrip(false); }} />}
      <nav className="section-tabs" aria-label="Trip sections">
        {["Expenses", "People", "Settle up"].map((label) => <button key={label} className="section-tab" aria-current={tab === label ? "page" : undefined} onClick={() => setTab(label)}>{label}</button>)}
      </nav>
      {tab === "Expenses" && <ExpensesPanel tripId={trip.id} workspace={workspace} busy={busy} setError={setError} onRefresh={onRefresh} goPeople={() => setTab("People")} />}
      {tab === "People" && <PeoplePanel tripId={trip.id} people={workspace.people} busy={busy} setError={setError} onRefresh={onRefresh} />}
      {tab === "Settle up" && <SettlementPanel tripId={trip.id} people={workspace.people} repayments={workspace.repayments} settlement={workspace.settlement} busy={busy} setError={setError} onRefresh={onRefresh} />}
    </section>
  );
}

function ExpensesPanel({ tripId, workspace, busy, setError, onRefresh, goPeople }) {
  const [editing, setEditing] = useState(null);
  const peopleById = useMemo(() => new Map(workspace.people.map((person) => [person.id, person.displayName])), [workspace.people]);

  async function saveExpense(body) {
    setError("");
    try {
      if (editing?.id) await api.updateExpense(tripId, editing.id, body);
      else await api.addExpense(tripId, body);
      setEditing(null);
      await onRefresh();
    } catch (error) { setError(error.message); }
  }

  async function deleteExpense(expense) {
    if (!window.confirm(`Delete “${expense.description}”?`)) return;
    setError("");
    try { await api.deleteExpense(tripId, expense.id); await onRefresh(); }
    catch (error) { setError(error.message); }
  }

  if (workspace.people.length === 0) {
    return <div className="empty-paper"><h3>Add people first.</h3><p>Add the names sharing these expenses.</p><button className="button button-primary" onClick={goPeople}>Add people</button></div>;
  }

  if (editing) {
    return <ExpenseForm people={workspace.people} initial={editing === "new" ? null : editing} busy={busy} onSave={saveExpense} onCancel={() => setEditing(null)} />;
  }

  const total = workspace.expenses.reduce((sum, expense) => sum + expense.totalAmountPaise, 0);
  return (
    <div className="page-stack expense-list">
      {workspace.expenses.length > 0 ? (
        <div className="list-heading"><h3>Expenses <span className="ink-total">{formatMoney(total)}</span></h3><button className="button button-primary" disabled={busy} onClick={() => setEditing("new")}>＋ Add expense</button></div>
      ) : (
        <div className="empty-paper"><h3>Go spend some money!</h3><button className="button button-primary" disabled={busy} onClick={() => setEditing("new")}>＋ Add expense</button></div>
      )}
      {workspace.expenses.map((expense) => (
        <article className="expense-row paper-card" key={expense.id}>
          <div className="expense-main">
            <h4>{expense.description}</h4>
            <p>{formatDate(expense.date)}{expense.date ? " · " : ""}Paid by {peopleById.get(expense.payerId) || "a participant"}{expense.taxPercent > 0 ? ` · ${expense.taxPercent}% tax` : ""}</p>
            <details className="expense-shares"><summary>Show shares</summary><div className="share-list">{expense.splits.map((split) => <div key={split.participantId}><span>{peopleById.get(split.participantId) || "Participant"}</span><b>{formatMoney(split.amountPaise)}</b></div>)}</div></details>
          </div>
          <div className="expense-actions"><strong>{formatMoney(expense.totalAmountPaise)}</strong><IconButton label="Edit expense" onClick={() => setEditing(expense)}><PencilIcon /></IconButton><button className="button button-small danger-button" onClick={() => deleteExpense(expense)}>Delete</button></div>
        </article>
      ))}
    </div>
  );
}

function SetupScreen() {
  return (
    <main className="auth-shell">
      <PaperCollage />
      <div className="auth-content"><Masthead /><section className="paper-panel setup-panel"><h2>Connect the file</h2><p>Add the Supabase and API values to <code>frontend/.env</code>, then restart the app.</p><ul><li><code>VITE_SUPABASE_URL</code></li><li><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></li><li><code>VITE_API_URL</code></li></ul></section></div>
    </main>
  );
}

function LoadingScreen({ label }) {
  return <main className="loading-screen"><span className="loading-mark">EF</span><p>{label}</p></main>;
}

function UpgradeForm({ busy, onCancel, onSave }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form className="paper-panel upgrade-form form-stack" onSubmit={(event) => { event.preventDefault(); onSave({ email, password }); }}>
      <div className="section-heading"><h3>Save this file to an account</h3><p>Your trips and expenses will stay with this account.</p></div>
      <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
      <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={6} required /></label>
      <div className="button-row"><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save account"}</button><button className="button" type="button" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
