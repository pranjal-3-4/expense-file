import { supabase } from "./supabase.js";

const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function request(path, options = {}) {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in again to continue.");

  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });
const tripPath = (tripId) => `/trips/${encodeURIComponent(tripId)}`;

export const api = {
  getTrips: () => request("/trips"),
  createTrip: (body) => request("/trips", json("POST", body)),
  updateTrip: (tripId, body) => request(tripPath(tripId), json("PATCH", body)),
  deleteTrip: (tripId) => request(tripPath(tripId), { method: "DELETE" }),

  getPeople: (tripId) => request(`${tripPath(tripId)}/participants`),
  addPerson: (tripId, displayName) => request(`${tripPath(tripId)}/participants`, json("POST", { displayName })),
  updatePerson: (tripId, personId, displayName) => request(
    `${tripPath(tripId)}/participants/${encodeURIComponent(personId)}`,
    json("PATCH", { displayName }),
  ),
  deletePerson: (tripId, personId) => request(
    `${tripPath(tripId)}/participants/${encodeURIComponent(personId)}`,
    { method: "DELETE" },
  ),

  getExpenses: (tripId) => request(`${tripPath(tripId)}/expenses`),
  addExpense: (tripId, body) => request(`${tripPath(tripId)}/expenses`, json("POST", body)),
  updateExpense: (tripId, expenseId, body) => request(
    `${tripPath(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
    json("PATCH", body),
  ),
  deleteExpense: (tripId, expenseId) => request(
    `${tripPath(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
    { method: "DELETE" },
  ),

  getRepayments: (tripId) => request(`${tripPath(tripId)}/repayments`),
  addRepayment: (tripId, body) => request(`${tripPath(tripId)}/repayments`, json("POST", body)),
  deleteRepayment: (tripId, repaymentId) => request(
    `${tripPath(tripId)}/repayments/${encodeURIComponent(repaymentId)}`,
    { method: "DELETE" },
  ),
  getSettlement: (tripId) => request(`${tripPath(tripId)}/settlement`),
};
