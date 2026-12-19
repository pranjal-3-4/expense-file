import { useState } from "react";
import { api } from "./api.js";
import { IconButton, PencilIcon } from "./Brand.jsx";

export default function PeoplePanel({ tripId, people, busy, setError, onRefresh }) {
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");

  async function addPerson(event) {
    event.preventDefault();
    if (!name.trim()) return;
    setError("");
    try { await api.addPerson(tripId, name.trim()); setName(""); await onRefresh(); }
    catch (error) { setError(error.message); }
  }

  async function saveName(personId) {
    if (!editingName.trim()) return;
    setError("");
    try { await api.updatePerson(tripId, personId, editingName.trim()); setEditingId(null); await onRefresh(); }
    catch (error) { setError(error.message); }
  }

  async function deletePerson(person) {
    if (!window.confirm(`Delete ${person.displayName}?`)) return;
    setError("");
    try { await api.deletePerson(tripId, person.id); await onRefresh(); }
    catch (error) { setError(error.message); }
  }

  return (
    <section className="page-stack people-panel">
      <div className="section-heading"><h3>People</h3><p>Add names for everyone sharing costs. They don’t need an account.</p></div>
      <form className="add-person-row" onSubmit={addPerson}>
        <label className="visually-hidden" htmlFor="new-person-name">Person’s name</label>
        <input id="new-person-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="Name" />
        <button className="button button-primary" disabled={busy || !name.trim()}>＋ Add person</button>
      </form>
      {people.length === 0 ? <div className="empty-paper"><h3>No people yet.</h3><p>Add the names on this file.</p></div> : (
        <div className="people-list">{people.map((person) => <article className="person-row paper-card" key={person.id}>
          {editingId === person.id ? (
            <form className="person-edit-form" onSubmit={(event) => { event.preventDefault(); saveName(person.id); }}>
              <input autoFocus value={editingName} onChange={(event) => setEditingName(event.target.value)} aria-label="Person’s new name" maxLength={120} />
              <button className="button button-small button-primary" disabled={busy || !editingName.trim()}>Save</button>
              <button className="button button-small" type="button" onClick={() => setEditingId(null)}>Cancel</button>
            </form>
          ) : <strong>{person.displayName}</strong>}
          {editingId !== person.id && <div className="person-actions">
            <IconButton label="Edit name" onClick={() => { setEditingId(person.id); setEditingName(person.displayName); }}><PencilIcon /></IconButton>
            <button className="button button-small danger-button" onClick={() => deletePerson(person)}>Delete</button>
          </div>}
        </article>)}</div>
      )}
    </section>
  );
}
