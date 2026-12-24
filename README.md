# Cloudflare starter

Create your own web app with an API and a database, running on **your**
Cloudflare account with its code in **your** GitHub account. One command does
the setup. It's built for small personal apps, which usually fit Cloudflare's
free plan.

There are three ways to use it:

| | Best if |
|---|---|
| [1. Run one command](#1-run-one-command) | you have a computer with a terminal |
| [2. Ask an AI assistant](#2-ask-an-ai-assistant) | you use Claude Code, Codex, Cursor or similar |
| [3. Use the button](#3-use-the-button) | you only have a browser or a phone |

You don't need to clone or fork this repository. Your app gets its own.

## Before you start

- A free [Cloudflare account](https://dash.cloudflare.com/sign-up)
- A free [GitHub account](https://github.com/signup)
- For ways 1 and 2, on your computer:
  [Node.js 22.19 or newer](https://nodejs.org), [git](https://git-scm.com/downloads)
  and the [GitHub CLI](https://cli.github.com)

## 1. Run one command

```bash
npx github:bhojnikhil/cloudflare-starter
```

It asks:

1. **A new GitHub repository, or one you already have?**
2. The name, and whether a new repository should be private (the default)
3. **Deploy automatically on every push?**

Then it signs you in to GitHub and Cloudflare in your browser if needed,
creates the repository and the database, deploys the app and pushes the code.
At the end it prints where everything is.

**If you choose automatic deploys,** it gives you a link to create a Cloudflare
API token with the right permissions filled in (Workers Scripts: Edit and
D1: Edit). Paste the token when asked. It's stored as a secret in your GitHub
repository. This is the one step Cloudflare doesn't let the command do for you.

**If you use a repository you already have,** it must be empty or hold only
things like a README. The command won't overwrite files, and it stops if the
repository already contains an app.

### Without questions

```bash
npx github:bhojnikhil/cloudflare-starter --new my-app --yes
npx github:bhojnikhil/cloudflare-starter --repo owner/name --yes
```

| Option | What it does |
|---|---|
| `--new <name>` | create a repository (`org/name` for an organisation) |
| `--repo <owner/name>` | use a repository you already have |
| `--name <name>` | name on Cloudflare; default is the repository name |
| `--private` / `--public` | who can see a new repository; default private |
| `--auto-deploy` / `--no-auto-deploy` | deploy on every push |
| `--account <id>` | which Cloudflare account, if you have several |
| `--local` | only write the files; use no accounts |
| `--yes` | don't ask questions; automatic deploys stay off unless requested |

With `--yes`, `--auto-deploy` reads the token from `CLOUDFLARE_API_TOKEN`.

## 2. Ask an AI assistant

Paste this into a coding assistant that can run commands:

```text
Set up a new Cloudflare app for me using the tool at
https://github.com/bhojnikhil/cloudflare-starter

Read its AGENTS.md first. Ask me whether to create a new GitHub repository or
use one I already have, and what to call it. Then run the tool with npx.
Don't clone that repository, push to it or open pull requests there. Work only
in my app's own repository.

The app I want: <describe it here>
```

- **On your computer,** the assistant uses your own sign-ins. If one is
  missing, it asks you to run `npx wrangler login` or `gh auth login`.
- **In a cloud or phone session,** the command needs `CLOUDFLARE_API_TOKEN` set
  in that environment, network access to `api.cloudflare.com`, and an empty
  GitHub repository connected to the session. If you don't have those, use the button below,
  then open a session on the repository it creates.

Never paste a token into a chat.

## 3. Use the button

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/bhojnikhil/cloudflare-starter/tree/main/template)

Cloudflare copies the starter into a new repository on your GitHub, creates the
database and deploys. Check the repository is set to private if you want that.
Every later push to its main branch deploys again. It can't use a repository
you already have; use the command for that.

## Make it private

**A new app can be opened by anyone with the link.** Before putting anything
personal in it:

1. Open [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages)
   and choose your app.
2. Open the **Domains** tab and turn on **Cloudflare Access**.
3. Allow only the email addresses you want.

A private GitHub repository hides the code, not the app.

## What you get

```
public/          the web page; everything here is public
src/index.js     the API
migrations/      database changes, applied in order
wrangler.jsonc   Cloudflare settings
AGENTS.md        notes for AI assistants working on your app
```

In your app's folder:

```bash
npm run dev      # try it locally with a local database
npm run deploy   # apply new migrations, then deploy
```

To change the database, add a file such as `migrations/0002_add_notes.sql`.
Don't edit one that has already been deployed. For passwords and API keys, use
`npx wrangler secret put NAME`, never the code.

## If something goes wrong

**Run the same command again from the same folder.** It continues where it
stopped and won't create a second repository or database.

| Message | What to do |
|---|---|
| Not signed in to Cloudflare | `npx wrangler login` |
| Not signed in to GitHub | `gh auth login -s workflow` |
| already has an app called … | add `--name another-name` |
| more than one Cloudflare account | add `--account <id>`; `npx wrangler whoami` lists them |
| asks for a workers.dev subdomain | choose one; Cloudflare needs it once per account |

**To remove an app,** delete the Worker and its D1 database in the Cloudflare
dashboard, then the repository on GitHub. Deleting the database deletes its data.

## Changing this tool

`bin/cli.js` is the command and `template/` is what new apps start from.
`npm test` runs it against fake accounts.
