# Wal CRM

Static admin website for Wal. Deployed on Vercel.

- `crm/` — the CRM page (generated from the main project; edit it there, then run `node tools/build-crm-site.cjs`).
- `vercel.json` — serves the CRM at `/` and forwards `/api/*` to the Wal API on Supabase.

No passwords, keys or user data are stored in this repository.
