# The Expense File

A paper-inspired expense tracker for shared trips and groups. Add local participant names, record costs, split equally or by shares, add tax, and keep a history of repayments.

## What it does

- Keeps expenses and people organized by trip or group
- Splits each cost equally or by a share ratio
- Adds an optional percentage tax before splitting
- Shows balances and suggested repayments, including partial payments
- Lets you use a guest file or sign in to keep it with an account

## How it works

The frontend is built with React. An Express API checks the signed-in session and reads or writes the data in Supabase. Participant names are local to each file; they do not need accounts.

## Run it locally

1. Install the dependencies with `npm install`.
2. Copy `frontend/.env.example` to `frontend/.env` and `backend/.env.example` to `backend/.env`.
3. Add your Supabase project URL and publishable key to both `.env` files. Set the API URL and frontend origin to the local values shown in the example files.
4. Start the app with `npm run dev`.

Never commit the `.env` files or a Supabase secret key. The `.gitignore` file excludes local environment files.

## About this project

The idea, product decisions, and visual direction are mine. I’m building it with AI coding help while I learn how the frontend, API, and database fit together.
