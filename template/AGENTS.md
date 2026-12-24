# Notes for coding assistants

- This is a real app. Commit, push and open pull requests in this repository
  only, never in `cloudflare-starter`, the template it came from.
- Files in `public/` are served to everyone. Never put secrets there.
- `src/index.js` handles every request that doesn't match a file in `public/`.
  The database is `env.DB` (Cloudflare D1, SQLite). Always bind values with
  `.prepare(...).bind(...)`.
- Database changes go in a new numbered file in `migrations/`. Never edit one
  that has been deployed, and never drop data without asking.
- Secrets: `npx wrangler secret put NAME`. For local use put them in
  `.dev.vars`, which git ignores. Never commit or print them.
- Test with `npm run dev`. `npm run deploy` changes the live app and database.
