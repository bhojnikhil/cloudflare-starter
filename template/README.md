# My app

A web page (`public/`), an API (`src/index.js`) and a D1 database (`migrations/`)
on Cloudflare Workers.

```bash
npm install
npm run dev      # run it locally with a local database
npm run deploy   # apply new migrations to the live database, then deploy
```

To change the database, add a new file such as `migrations/0002_add_notes.sql`.
Never edit a migration that has already been deployed.

The app is **public** until you add sign-in or turn on Cloudflare Access
(Cloudflare dashboard → Workers & Pages → this app → **Domains**).
