# Notes for coding assistants

This repository is a public tool that creates apps. It is not an app.

**If someone wants an app, do not build it here.** Don't clone this repository
for them, and don't push branches or open pull requests to it. Instead:

1. Ask: a new GitHub repository (what name, private or public?) or one they
   already have (`owner/name`)?
2. Ask whether pushes to the main branch should deploy automatically.
3. Run the tool from the folder that should hold the app, with their answers:

   ```bash
   npx -y github:bhojnikhil/cloudflare-starter --new my-app --private --yes
   npx -y github:bhojnikhil/cloudflare-starter --repo owner/name --yes
   ```

   Add `--auto-deploy` only if `CLOUDFLARE_API_TOKEN` is already set in the
   environment. `--help` lists every option.
4. If it asks for a sign-in, have the person run `npx wrangler login` or
   `gh auth login` themselves. Never ask them to paste a token into the chat.
5. Work only in the new app's folder and repository from then on, and tell them
   the app is public until they turn on Cloudflare Access.

**In a cloud session** (such as Claude Code on the web or a phone) `--new` can't
work, because the session only reaches repositories connected to it. Instead:

1. Create the app's repository (in Claude Code: `offer_new_repository`, or have
   the person use https://github.com/new), left empty.
2. Connect it to the session with push access (in Claude Code: `add_repo`).
3. Check `CLOUDFLARE_API_TOKEN` is set (in Claude Code: `request_credential` for
   `api.cloudflare.com`) and that `api.cloudflare.com` is reachable (in Claude
   Code: `update_environment`).
4. From an empty folder, run the tool with `--repo owner/name --yes`.
   If the session adds the saved token to requests itself, set
   `CLOUDFLARE_API_TOKEN` to a placeholder for that command, and don't use
   `--auto-deploy`: it would save the placeholder to GitHub.

If Cloudflare can't be reached, point the person to the button in the README.

If a step fails, fix the cause and run the same command again: it continues
where it stopped.

**Changing the tool itself** (only when its owner asks): `bin/cli.js` is the
command, `template/` is what new apps start from. Run `npm test`.
