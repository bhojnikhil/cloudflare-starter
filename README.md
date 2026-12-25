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

**For automatic deploys,** it ends with links and exact settings for connecting
your repository to Cloudflare. You do that part in the browser; see
[Deploy on every push](#deploy-on-every-push).

**If you use a repository you already have,** it must be empty or hold only
things like a README. The command won't overwrite files, and it stops if the
repository already contains an app. The exception is an app made from this
starter that isn't on Cloudflare yet: the command puts it there.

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
| `--auto-deploy` / `--no-auto-deploy` | show the steps for deploying on every push (the default), or don't |
| `--account <id>` | which Cloudflare account, if you have several |
| `--device` | sign in to Cloudflare with a link you can open on any device |
| `--local` | only write the files; use no accounts |
| `--yes` | don't ask questions; use defaults |

For scripts: `--auto-deploy` with `CLOUDFLARE_API_TOKEN` set deploys through
GitHub Actions instead, and saves that token as a secret in your repository.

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

It should prompt you for each step:

1. **GitHub:** choose or create the repository.
2. **Cloudflare:** open a sign-in link and tap Approve. No API key.
3. In a cloud or phone session, you may also be asked to allow
   `api.cloudflare.com` and `dash.cloudflare.com`.

Everyone signs in to their own accounts. If your assistant can't reach
Cloudflare, use the button below instead.

Never paste a token into a chat.

## 3. Use the button

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/bhojnikhil/cloudflare-starter/tree/main/template)

Cloudflare copies the starter into a new repository on your GitHub, creates the
database and deploys. Check the repository is set to private if you want that.
Every later push to its main branch deploys again. It can't use a repository
you already have, and it can't read private ones; use the command for those.

## Deploy on every push

Apps made with the button already do this. Otherwise, connect the repository
once. There is no API key to copy, and private repositories work.

1. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages),
   open your app, then **Settings → Builds → Connect**. Choose GitHub and your
   repository. If it isn't listed,
   [give Cloudflare access to it](https://github.com/apps/cloudflare-workers-and-pages/installations/new)
   and reload the page.
2. Set these and save:

   | Setting | Value |
   |---|---|
   | Production branch | `main` |
   | Build command | empty |
   | Deploy command | `npm run deploy` (the default skips database changes) |
   | API token | Create new token |

3. In [API tokens](https://dash.cloudflare.com/profile/api-tokens), edit the new
   build token. In its account permissions, tick **D1: Edit** if it isn't
   ticked, and save.
4. Push a change to `main`. The result appears next to the commit on GitHub.

From then on, whatever reaches `main` is live.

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
| the Cloudflare sign-in link expired | run the command again for a new one |
| already has an app called … | add `--name another-name` |
| more than one Cloudflare account | add `--account <id>`; `npx wrangler whoami` lists them |
| build token … has been deleted or rolled | in the app's **Settings → Builds**, set **API token** to **Create new token**, add D1: Edit to it, retry the build |
| the build fails on database migrations | add **D1: Edit** to the build token (step 3 above), retry the build |
| asks for a workers.dev subdomain | choose one; Cloudflare needs it once per account |

**To remove an app,** delete the Worker and its D1 database in the Cloudflare
dashboard, then the repository on GitHub. Deleting the database deletes its data.

## Changing this tool

`bin/cli.js` is the command and `template/` is what new apps start from.
`npm test` runs it against fake accounts.
