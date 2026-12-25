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

   Add `--no-auto-deploy` if they don't want automatic deploys. `--help` lists
   every option.
4. If a sign-in is needed, the tool prints a link and waits for the person to
   approve it. Run it in the background, read its output, and give them the
   link and code straight away. Never ask for a token or API key in the chat.
5. Unless they declined automatic deploys, the tool ends with steps for
   connecting GitHub to Cloudflare. Only the person can do them, in their
   browser. Give them the steps one at a time with the links. Then push a small
   change and check that the commit's "Workers Builds" check passes. Setup isn't
   finished until it does.
6. Work only in the new app's folder and repository from then on, and tell them
   the app is public until they turn on Cloudflare Access.

**In a cloud session** (such as Claude Code on the web or a phone) `--new` can't
work, because the session only reaches repositories connected to it. Instead:

1. Create the app's repository (in Claude Code: `offer_new_repository`, or have
   the person use https://github.com/new), left empty.
2. Connect it to the session with push access (in Claude Code: `add_repo`).
3. Make sure `api.cloudflare.com` and `dash.cloudflare.com` are reachable (in
   Claude Code: `update_environment` asks the person to allow them).
4. From an empty folder, run the tool with `--repo owner/name --yes`.

Use the app's prompts and forms for each of these. Don't ask for an API key.

If Cloudflare can't be reached, point the person to the button in the README.

If a step fails, fix the cause and run the same command again: it continues
where it stopped.

**Changing the tool itself** (only when its owner asks): `bin/cli.js` is the
command, `template/` is what new apps start from. Run `npm test`.
