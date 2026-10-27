# Wal CRM

Static admin website for Wal. Deployed on Vercel.

- `crm/` — the CRM page (generated from the main project; edit it there, then run `node tools/build-crm-site.cjs`).
- `vercel.json` — serves the CRM at `/` and forwards `/api/*` to the Wal API on Supabase.

No passwords, keys or user data are stored in this repository.

The language selector on sign-in and in the dashboard offers English and Deutsch. The device remembers the selection. Interface labels are translated while names, Wallet IDs, addresses and entered form values are preserved.
