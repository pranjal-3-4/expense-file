# The Expense File: code learning guide

This guide follows one real action through the app: adding an expense. That shows how React, the API, and Supabase fit together. The remaining features use the same pattern.

## 1. The three parts

- **React frontend**: draws the screens, collects form values, and shows results. Start at `frontend/src/main.jsx`, then `frontend/src/App.jsx`.
- **Express backend**: receives HTTP requests, checks the signed-in user, validates data, and asks Supabase to read or save it. Start at `backend/src/server.js`, then `backend/src/routes.js`.
- **Supabase**: stores the rows in PostgreSQL and checks row access with its authentication token and database policies. The structure and policies are in `supabase/schema.sql`.

The flow is: a button click changes React state → `frontend/src/api.js` sends an HTTP request → `backend/src/routes.js` checks and handles it → Supabase reads or writes rows → JSON comes back → React redraws the screen.

## 2. Start-up files

### `package.json` (project root)

- `private` stops this project from being accidentally published as an npm package.
- `workspaces` tells npm that `frontend` and `backend` are two packages in one project.
- `dev` starts both development servers together: Vite for the browser and Node for the API.
- `build` asks Vite to create the deployable frontend files.
- `concurrently` is the small utility that starts both commands in one terminal.

### `frontend/src/main.jsx`

This is the browser entry point. It imports React, the DOM renderer, `App`, and the stylesheet. `createRoot(...).render(...)` tells React which HTML element to own and displays `<App />` inside it.

### `frontend/vite.config.js` and `frontend/index.html`

Vite is the development server and build tool. The config enables React's JSX transform. The HTML file provides the root element and loads `main.jsx`; React builds the visible page from there.

## 3. Login and session

### `frontend/src/supabase.js`

Reads the two `VITE_SUPABASE_*` environment values and creates the browser's Supabase client. The publishable key is intended for browser code; database row policies protect each user's records. The file exports the client and a boolean that says whether configuration exists.

### `frontend/src/AuthScreen.jsx`

This component draws sign-in, sign-up, and guest forms. When a form is submitted, it calls a function supplied by `App`; it doesn't access database tables itself. A guest still receives a Supabase session, so their data can be saved under that account and later kept by upgrading it.

### `App.jsx`: session state

`useState` stores values React needs to remember, such as the current session, trips, selected trip, and errors. `useEffect` runs work tied to the component lifecycle: it reads the existing session, listens for sign-in changes, and fetches trips when a session exists. The cleanup function unsubscribes when the component leaves the page.

`signIn`, `signUp`, `continueAsGuest`, `exitFile`, and `upgradeGuest` call Supabase Auth. `run` wraps an action with a busy state and a shared error message, so forms can disable themselves and display failures consistently.

## 4. Following “Add expense” through the code

### A. Form: `frontend/src/ExpenseForm.jsx`

The component receives `people`, an optional existing expense (`initial`), and callbacks (`onSave`, `onCancel`). Each `useState` call holds one editable field: description, date, payer, amount, tax toggle, split type, selected people, and share ratios.

`useMemo` calculates a preview when its listed inputs change. It avoids recalculating the preview on unrelated redraws. The preview is only for display; the backend recalculates final paise amounts before saving.

`togglePerson` copies the selected-person `Set` and adds or removes one ID. React state should be replaced with a new value instead of mutating the existing one, so React sees the change.

`submit` prevents the browser's default page reload, validates the entered values, converts rupees to integer paise, builds the selected split rows, then calls `onSave`. The button and form elements render from state, so selecting a split option updates its selected styling and the preview.

### B. Frontend request: `frontend/src/api.js`

`request(path, options)` gets the current session's access token and sends `fetch` to the configured API URL. It includes the token in the `Authorization: Bearer ...` header. A `204` response means a delete succeeded without a response body; other responses are decoded as JSON. Non-success responses become readable JavaScript errors.

The exported `api` object gives the React components named functions such as `addExpense`, `getTrips`, and `addRepayment`. These are small wrappers that choose the URL and HTTP method. `json(method, body)` serializes request data into JSON. `tripPath` safely encodes a trip ID for use in a URL.

### C. Server entry: `backend/src/server.js`

Express creates the web server. `cors` allows the configured frontend website to call it. `express.json` reads JSON request bodies and limits their size. `/api/health` lets the hosting service check whether the process is alive. `/api` is connected to the router. The last middleware turns errors into JSON responses; expected input errors keep their status and unexpected server errors are logged without exposing details to a visitor.

### D. Authentication: `backend/src/supabase.js`

`requireUser` reads the bearer token. It asks Supabase Auth to verify that token, then creates a Supabase database client that sends the same token with its queries. This matters: row-level security sees the real user's identity, instead of the backend having unrestricted service-role access. Routes are protected by adding this middleware to the router.

### E. Expense route: `backend/src/routes.js`

`POST /trips/:tripId/expenses` runs in order:

1. `requireTrip` checks that this signed-in user owns the trip.
2. `parseExpenseInput` calls the shared validation/calculation code.
3. `requireParticipants` ensures the payer and split people belong to this trip.
4. `persistExpense` calls the database function to save the expense and its split rows in one transaction, then reads the saved row back.
5. The route responds with JSON and status `201` (created).

The `GET`, `PATCH`, and `DELETE` routes use the same ownership check. `toTrip`, `toParticipant`, `toExpense`, and `toRepayment` convert database `snake_case` fields to frontend `camelCase` fields.

### F. Money rules: `backend/src/money.js`

`validateExpenseInput` checks required fields, currency amounts, tax limits, split type, and unique participants. Amounts are stored as integer paise, so ₹12.34 is `1234`; using integers avoids floating-point rounding errors in balances. `BigInt` is used for intermediate multiplication when calculating tax and ratios.

`divideByShares` first assigns each person the whole-paise portion of their ratio. Any leftover paise goes to the people with the largest fractional remainder, so the shares always add up exactly to the total.

`calculateBalances` adds what a person paid and subtracts their assigned shares; repayments move those balances toward zero. A positive balance means the person should receive money, and a negative balance means they owe money.

`minimumTransfers` searches for a short set of payments that clears all balances. It skips repeated balance states with a memo map. This feature is exponential in the worst case, so it is meant for ordinary small groups.

## 5. Other React screens

- `Brand.jsx`: reusable masthead, decorative newspaper/receipt/currency shapes, and icon buttons.
- `PeoplePanel.jsx`: add, edit, and remove local participant names. These people don't sign in.
- `SettlementPanel.jsx`: displays balances, suggests payments, records full or partial repayments, and shows repayment history.
- `frontend/src/money.js`: browser-side formatting and preview math. It formats paise as rupees; the backend remains authoritative when saving.
- `styles.css`: visual appearance and responsive layout. React supplies class names; CSS decides colors, spacing, hover, focus, and selected states.

## 6. Database: `supabase/schema.sql`

- `trips` belongs to an authenticated owner.
- `participants` are names inside one trip.
- `expenses` stores description, payer, base amount, tax, total, and split method.
- `expense_splits` stores the exact amount assigned to each person for each expense.
- `repayments` stores recorded payments between participants.
- Foreign keys keep references valid; indexes speed up common trip queries.
- Row-level security (RLS) policies allow authenticated users to access rows only when their trip belongs to them.
- `save_expense` writes the expense and its splits atomically. If either part fails, PostgreSQL rolls back the transaction. It also checks that split amounts add to the expense total.

## 7. Running and deploying

The root `npm install` installs dependencies for both workspaces. `npm run dev` starts Vite and Express. The frontend reads `frontend/.env`; the API reads `backend/.env`. Copy the example files and fill in the values from Supabase. Never commit the real `.env` files; `.gitignore` excludes them.

`netlify.toml` tells Netlify to build and publish the Vite frontend. `render.yaml` describes the Express service for Render. Set the matching environment variables in each host's settings after the Supabase project exists.

## 8. A good learning order

1. Read `ExpenseForm.jsx` and `frontend/src/money.js` to understand state and calculations.
2. Follow `frontend/src/api.js` into the matching route in `backend/src/routes.js`.
3. Read `backend/src/supabase.js` to understand how the user token reaches database policies.
4. Trace that route to `supabase/schema.sql` and inspect the stored rows.
5. Repeat the same path for people and repayments.

When learning, change one small thing, predict what it will affect, then run the app and compare. Avoid trying to memorize syntax; the important skill is following the data from the screen to the database and back.
