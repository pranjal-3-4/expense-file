# Expense Splitter

A expense tracker for shared trips and groups. we can add participant names, record costs, split equally or by shares, add tax, and keep a history of repayments.

## What it does

- Keeps expenses and people organized by trip or group
- Splits each cost equally or by a share ratio
- Adds an optional percentage tax before splitting
- Shows balances and suggested repayments, including partial payments
- Lets you use a guest file or sign in to keep it with an account

## How it works

The frontend is built with React. An Express API checks the signed-in session and reads or writes the data in Supabase. Participant names are local to each file; they do not need accounts.

## About this project

The idea, product decisions, and visual direction are mine. i built it with AI coding help while I also learnt how the frontend, API, and database fit together and i connected it myself.
