#!/usr/bin/env node
// Creates (or continues) an app: GitHub repo + Cloudflare Worker + D1 database.
// No dependencies. Every step checks what already exists, so re-running is safe.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TEMPLATE = path.join(HERE, 'template');
const STARTER = 'cloudflare-starter';
const NO_DB = '00000000-0000-0000-0000-000000000000';
const RUN = 'npx github:bhojnikhil/cloudflare-starter';
const HELP = `Create an app on your own Cloudflare and GitHub accounts.

  ${RUN}                      asks what it needs
  ${RUN} --new my-app         new GitHub repository
  ${RUN} --repo owner/name    repository you already have

Options
  --new <name>       create a GitHub repository (or owner/name for an organisation)
  --repo <o/name>    use an existing GitHub repository
  --name <name>      Cloudflare app name (default: the repository name)
  --private          make the new repository private (default)
  --public           make the new repository public
  --auto-deploy      deploy on every push (the default): shows how to connect
                     GitHub to Cloudflare, or uses CLOUDFLARE_API_TOKEN if set
  --no-auto-deploy   leave that out
  --account <id>     Cloudflare account ID, if you have more than one
  --device           sign in to Cloudflare with a link you can open on any device
  --local            only write the files into a folder; touch no accounts
  --yes              don't ask questions; use defaults
  --help             show this
`;

class Stop extends Error {}
const stop = (message) => { throw new Stop(message); };
const step = (message) => console.log(`\n→ ${message}`);

/** Runs a command. Output is shown unless capture is set. */
function run(cmd, args, { cwd, capture = false, input, check = true, env } = {}) {
  const r = spawnSync(cmd, args, {
    cwd, input, encoding: 'utf8', env: { ...process.env, ...env },
    stdio: [input === undefined ? 'inherit' : 'pipe', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
    shell: process.platform === 'win32' && cmd === 'npm', // npm is a .cmd file there
  });
  const out = { ok: r.status === 0, stdout: r.stdout || '', stderr: r.stderr || (r.error ? r.error.message : '') };
  if (check && !out.ok) {
    stop(`"${cmd === process.execPath ? 'wrangler' : cmd} ${args.filter((a) => !a.endsWith('wrangler.js')).join(' ')}" failed.${capture ? '\n' + (out.stderr || out.stdout).trim() : ''}`);
  }
  return out;
}
const has = (cmd) => run(cmd, ['--version'], { capture: true, check: false }).ok;

let rl;
let interactive = false;
let device = false; // sign in with a link instead of opening a browser here
async function ask(question, fallback) {
  if (!interactive) return fallback;
  rl ??= createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`${question}${fallback ? ` [${fallback}]` : ''}: `)).trim();
  return answer || fallback;
}
const yes = async (question, fallback) => /^y/i.test(await ask(`${question} (y/n)`, fallback ? 'y' : 'n'));
const closePrompt = () => { rl?.close(); rl = undefined; };

const validName = (n) => /^[a-z0-9]([a-z0-9-]{0,52}[a-z0-9])?$/.test(n || '');
const validRepo = (r) => /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(r || '');
const toName = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 54).replace(/-+$/, '');

// ------------------------------------------------------------ GitHub
// REST only: some hosted coding sessions block the GraphQL calls `gh repo` uses.
const gh = (args, opts) => run('gh', args, { capture: true, ...opts });
const ghJson = (args) => JSON.parse(gh(['api', ...args]).stdout);
const git = (cwd, args, opts) => run('git', args, { cwd, capture: true, ...opts });
/** Adds gh's sign-in for this one command, without changing the user's git config. */
const GH_CREDENTIALS = ['-c', 'credential.https://github.com.helper=!gh auth git-credential'];

function githubUser(wantWorkflow) {
  let who = gh(['api', '-i', 'user'], { check: false });
  if (!who.ok) {
    step('Signing in to GitHub');
    closePrompt();
    run('gh', ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '-s', 'workflow']);
    who = gh(['api', '-i', 'user']);
  }
  const scopes = /^x-oauth-scopes:[ \t]*(.*?)\r?$/im.exec(who.stdout)?.[1];
  if (wantWorkflow && scopes && !/\bworkflow\b/.test(scopes)) {
    // GitHub refuses pushes that add a workflow file without this permission.
    if (!interactive) stop('GitHub needs one more permission. Run "gh auth refresh -h github.com -s workflow", then run this again.');
    closePrompt();
    run('gh', ['auth', 'refresh', '-h', 'github.com', '-s', 'workflow']);
  }
  return JSON.parse(who.stdout.slice(who.stdout.search(/^\{/m)));
}

function findRepo(slug) {
  const r = gh(['api', `repos/${slug}`], { check: false });
  if (r.ok) return JSON.parse(r.stdout);
  if (/not enabled for this session/i.test(r.stderr + r.stdout)) {
    stop(`This cloud session isn't connected to ${slug}. Nothing was created.
1. Create ${slug} on GitHub if it doesn't exist: https://github.com/new
2. Connect that repository to this session (in Claude Code: the add_repo tool, with push access).
3. Run: ${RUN} --repo ${slug} --yes
Step 3 prints a Cloudflare sign-in link. It needs network access to api.cloudflare.com and dash.cloudflare.com.`);
  }
  if (/404/.test(r.stderr + r.stdout)) return null;
  return stop(`Couldn't look up ${slug} on GitHub.\n${r.stderr.trim()}`);
}

function createRepo(slug, login, isPrivate) {
  const [owner, name] = slug.split('/');
  const route = owner.toLowerCase() === login.toLowerCase() ? 'user/repos' : `orgs/${owner}/repos`;
  return ghJson([route, '-f', `name=${name}`, '-F', `private=${isPrivate}`]);
}

const originSlug = (dir) => /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/i.exec(
  git(dir, ['config', '--get', 'remote.origin.url'], { check: false }).stdout.trim())?.[1];

// ------------------------------------------------------------ files
const configPath = (dir) => path.join(dir, 'wrangler.jsonc');
const readConfig = (dir) => fs.readFileSync(configPath(dir), 'utf8');
const configName = (text) => /"name"\s*:\s*"([^"]+)"/.exec(text)?.[1];
const configDbId = (text) => /"binding"\s*:\s*"DB"[\s\S]*?"database_id"\s*:\s*"([^"]+)"/.exec(text)?.[1];

/** True if this folder already holds an app made by this tool. */
function isStarterApp(dir) {
  if (!fs.existsSync(configPath(dir))) return false;
  return !!configDbId(readConfig(dir)) && fs.existsSync(path.join(dir, 'migrations'));
}

/** Adds the starter files. Never overwrites anything the repo already has. */
export function scaffold(dir, name) {
  const other = ['wrangler.toml', 'wrangler.json', 'wrangler.jsonc', 'cloudflare.config.ts'].find((f) => fs.existsSync(path.join(dir, f)));
  if (other) stop(`This repository already has its own Cloudflare setup (${other}), so nothing was changed.`);
  const clash = ['package.json', 'src/index.js', 'public', 'migrations'].filter((f) => fs.existsSync(path.join(dir, f)));
  if (clash.length) {
    stop(`This repository already has ${clash.join(', ')}. Nothing was changed. Use an empty repository, or ask a coding assistant to fit the starter into this one.`);
  }
  fs.cpSync(TEMPLATE, dir, {
    recursive: true, force: false,
    filter: (src) => !['node_modules', '.wrangler', 'package-lock.json', '.gitignore'].includes(path.basename(src)),
  });
  // Written here because npm leaves .gitignore out of packages.
  const ignore = path.join(dir, '.gitignore');
  const had = fs.existsSync(ignore) ? fs.readFileSync(ignore, 'utf8') : '';
  const missing = ['node_modules/', '.wrangler/', '.dev.vars', '.env'].filter((l) => !had.split(/\r?\n/).includes(l));
  if (missing.length) fs.writeFileSync(ignore, (had && !had.endsWith('\n') ? had + '\n' : had) + missing.join('\n') + '\n');
  for (const file of ['wrangler.jsonc', 'package.json']) {
    const p = path.join(dir, file);
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll(STARTER, name));
  }
  const page = path.join(dir, 'public/index.html');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replaceAll('My app', name));
}

// ------------------------------------------------------------ Cloudflare
function wrangler(dir, args, opts = {}) {
  return run(process.execPath, [path.join(dir, 'node_modules/wrangler/bin/wrangler.js'), ...args],
    { cwd: dir, ...opts, env: { WRANGLER_HIDE_BANNER: 'true', ...opts.env } });
}

async function cloudflareAccount(dir, wanted) {
  const who = () => {
    const r = wrangler(dir, ['whoami', '--json'], { capture: true, check: false });
    try { return JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))); } catch { return { loggedIn: false, error: r.stderr }; }
  };
  let me = who();
  if (!me.loggedIn) {
    step('Signing in to Cloudflare');
    closePrompt();
    if (interactive && !device) wrangler(dir, ['login']);
    else {
      // Prints a link that can be approved on any device, and waits for it.
      console.log('Open the link below, check the code matches, and approve it. No API key needed.');
      wrangler(dir, ['login', '--device', '--browser=false', '--scopes', 'account:read', 'user:read', 'workers_scripts:write', 'd1:write']);
    }
    me = who();
    if (!me.loggedIn) stop('Cloudflare sign-in did not finish. Run this again.');
  }
  const accounts = me.accounts || [];
  const pick = wanted || process.env.CLOUDFLARE_ACCOUNT_ID;
  if (pick) {
    if (accounts.length && !accounts.some((a) => a.id === pick)) stop(`Your Cloudflare sign-in can't use account ${pick}.`);
    return pick;
  }
  if (accounts.length === 1) return accounts[0].id;
  if (!accounts.length) stop('No Cloudflare account found. Pass --account <id>.');
  accounts.forEach((a, i) => console.log(`  ${i + 1}. ${a.name} (${a.id})`));
  if (!interactive) stop('You have more than one Cloudflare account. Pass --account <id>.');
  return accounts[Number(await ask('Which Cloudflare account?', '1')) - 1]?.id ?? stop('That is not one of the accounts.');
}

/** Deploying over an existing app of the same name would replace it. */
function assertNameFree(dir, name, env) {
  const r = wrangler(dir, ['deployments', 'list', '--name', name, '--json'], { capture: true, check: false, env });
  if (r.ok) stop(`Your Cloudflare account already has an app called "${name}". Nothing was deployed. Choose another with --name.`);
  if (!/10007|10090|does not exist/i.test(r.stdout + r.stderr)) stop(`Couldn't check whether "${name}" is free on Cloudflare.\n${(r.stderr || r.stdout).trim()}`);
}

/** Cloudflare only lets the account owner connect a repository, in the browser. */
const connectSteps = (account, worker, slug, branch) => `
ONE STEP LEFT, so every push to ${branch} updates the app. No API key to copy.

1. Open https://dash.cloudflare.com/${account}/workers/services/view/${worker}/production/settings
   Under Builds, choose Connect, then GitHub, then ${slug}.
   Not listed? Give Cloudflare access to it, then reload the page:
   https://github.com/apps/cloudflare-workers-and-pages/installations/new
2. Set these and save:
     Production branch   ${branch}
     Build command       (empty)
     Deploy command      npm run deploy
     API token           Create new token
3. Open https://dash.cloudflare.com/profile/api-tokens and edit the new build token.
   In its account permissions, tick D1: Edit if it isn't ticked, and save.
4. Push any change to ${branch}. The result shows next to the commit on GitHub.
`;

// ------------------------------------------------------------ main
async function main() {
  const { values: o } = parseArgs({
    options: {
      new: { type: 'string' }, repo: { type: 'string' }, name: { type: 'string' }, account: { type: 'string' },
      private: { type: 'boolean' }, public: { type: 'boolean' }, local: { type: 'boolean' }, device: { type: 'boolean' },
      'auto-deploy': { type: 'boolean' }, 'no-auto-deploy': { type: 'boolean' },
      yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (o.help) { console.log(HELP); return; }
  if (o.new && o.repo) stop('Use either --new or --repo, not both.');
  if (o.private && o.public) stop('Use either --private or --public, not both.');
  interactive = !o.yes && !!process.stdin.isTTY;
  device = !!o.device;

  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 19)) stop(`Node.js 22.19 or newer is needed (you have ${process.versions.node}). Get it from https://nodejs.org`);

  // --- which repository?
  let existing = o.repo;
  let fresh = o.new;
  if (!existing && !fresh) {
    if (!interactive) stop(`Say which repository to use: --new <name> or --repo <owner/name>.\n\n${HELP}`);
    console.log('Where should the app live?\n  1. A new GitHub repository\n  2. A GitHub repository I already have');
    if (await ask('Choose', '1') === '2') existing = await ask('Repository (owner/name)');
    else fresh = await ask('Name for the new repository', 'my-app');
  }
  if (existing) existing = existing.replace(/^https:\/\/github\.com\//i, '').replace(/(\.git)?\/?$/, '');
  if (existing && !validRepo(existing)) stop('Write the repository as owner/name.');
  if (fresh && !validRepo(fresh.includes('/') ? fresh : `me/${fresh}`)) stop('Repository names use letters, digits, dots, dashes and underscores.');
  const repoName = (existing || fresh).split('/').pop();
  if (repoName.toLowerCase() === STARTER) stop(`"${STARTER}" is the template itself. Choose another repository for your app.`);
  const appName = o.name || toName(repoName);
  if (!validName(appName)) stop('App names use lowercase letters, digits and dashes (54 at most). Set one with --name.');
  const dir = path.resolve(repoName);

  if (o.local) {
    if (fs.existsSync(dir)) stop(`The folder ${dir} already exists.`);
    fs.mkdirSync(dir);
    scaffold(dir, appName);
    console.log(`\nFiles are in ${dir}. Try it with: cd ${repoName} && npm install && npm run dev`);
    return;
  }

  for (const [cmd, url] of [['git', 'https://git-scm.com/downloads'], ['gh', 'https://cli.github.com']]) {
    if (!has(cmd)) stop(`"${cmd}" is not installed. Get it from ${url}, then run this again.`);
  }

  let isPrivate = !o.public;
  if (fresh && interactive && !o.public && !o.private) isPrivate = await yes('Keep the new repository private?', true);
  let auto = !o['no-auto-deploy'];
  if (auto && !o['auto-deploy'] && interactive) auto = await yes('Deploy automatically on every push to GitHub?', true);
  // With a token (for scripts) GitHub deploys. Otherwise Cloudflare does, once the person connects the repository.
  const deployToken = auto && o['auto-deploy'] ? process.env.CLOUDFLARE_API_TOKEN : undefined;

  // --- GitHub repository and folder
  const user = githubUser(!!deployToken);
  const slug = existing || (fresh.includes('/') ? fresh : `${user.login}/${fresh}`);
  const resuming = fs.existsSync(dir);
  if (resuming && originSlug(dir)?.toLowerCase() !== slug.toLowerCase()) stop(`The folder ${dir} already exists and isn't ${slug}. Run this from another folder.`);
  let repo = findRepo(slug);
  if (existing && !repo) stop(`${slug} doesn't exist, or your GitHub sign-in can't see it.`);
  if (fresh && repo && !resuming) stop(`${slug} already exists. To use it, run: ${RUN} --repo ${slug}`);
  if (repo && repo.permissions && !repo.permissions.push) stop(`Your GitHub sign-in can't push to ${slug}.`);
  if (!repo) {
    step(`Creating ${isPrivate ? 'private' : 'public'} repository ${slug}`);
    repo = createRepo(slug, user.login, isPrivate);
  }
  const branch = repo.default_branch || 'main';
  if (resuming) {
    step(`Continuing in ${dir}`);
  } else {
    step(`Getting ${slug}`);
    git(process.cwd(), [...GH_CREDENTIALS, 'clone', `https://github.com/${slug}.git`, dir]);
  }
  if (!git(dir, ['rev-parse', 'HEAD'], { check: false }).ok) git(dir, ['symbolic-ref', 'HEAD', `refs/heads/${branch}`]);
  const current = git(dir, ['symbolic-ref', '--short', 'HEAD'], { check: false }).stdout.trim();
  if (current !== branch) stop(`${dir} is on "${current || 'no branch'}". Switch to "${branch}" and run this again.`);

  // --- files
  if (!isStarterApp(dir)) {
    if (existing && fs.readdirSync(dir).length > 1 && interactive
      && !await yes(`${slug} isn't empty. Add the starter files next to what's there and push to "${branch}"?`, false)) stop('Nothing was changed.');
    step('Adding the starter files');
    scaffold(dir, appName);
  }
  const name = configName(readConfig(dir));
  if (o.name && o.name !== name) {
    if (configDbId(readConfig(dir)) !== NO_DB) stop(`This app is already set up as "${name}", so it can't be renamed here.`);
    fs.writeFileSync(configPath(dir), readConfig(dir).replaceAll(`"${name}"`, `"${o.name}"`).replaceAll(`"${name}-db"`, `"${o.name}-db"`));
  }
  const worker = o.name || name;

  step('Installing');
  run('npm', ['install', '--no-fund', '--no-audit'], { cwd: dir });

  // --- Cloudflare
  const account = await cloudflareAccount(dir, o.account);
  const env = { CLOUDFLARE_ACCOUNT_ID: account };
  if (configDbId(readConfig(dir)) === NO_DB) {
    assertNameFree(dir, worker, env);
    step(`Creating database ${worker}-db`);
    wrangler(dir, ['d1', 'create', `${worker}-db`, '--binding', 'DB', '--update-config'], { env });
    if (configDbId(readConfig(dir)) === NO_DB) stop('The database was created but its ID was not saved in wrangler.jsonc. Copy it from the output above, then run this again.');
  }
  closePrompt(); // wrangler may ask its own questions on a first deploy
  step('Setting up the tables and deploying');
  run('npm', ['run', 'deploy'], { cwd: dir, env });

  // --- deploy on push
  if (deployToken) {
    step('Saving the deploy token in GitHub');
    gh(['secret', 'set', 'CLOUDFLARE_API_TOKEN', '--repo', slug], { input: deployToken });
    gh(['secret', 'set', 'CLOUDFLARE_ACCOUNT_ID', '--repo', slug], { input: account });
    const file = path.join(dir, '.github/workflows/deploy.yml');
    if (!fs.existsSync(file)) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, fs.readFileSync(path.join(HERE, 'workflows/deploy.yml'), 'utf8').replace('BRANCH', JSON.stringify(branch)));
    }
  }

  // --- save to GitHub
  git(dir, ['add', '-A']);
  if (!git(dir, ['diff', '--cached', '--quiet'], { check: false }).ok) {
    const identity = git(dir, ['config', 'user.email'], { check: false }).ok ? []
      : ['-c', `user.name=${user.login}`, '-c', `user.email=${user.id}+${user.login}@users.noreply.github.com`];
    git(dir, [...identity, 'commit', '-m', 'Set up Cloudflare Worker and D1 database']);
  }
  step(`Pushing to ${slug}`);
  git(dir, [...GH_CREDENTIALS, 'push', '-u', 'origin', branch]);

  console.log(`
Done.
  Code     https://github.com/${slug}
  Folder   ${dir}
  App      the workers.dev address printed above
  Updates  ${deployToken ? `push to ${branch}` : 'npm run deploy'}

The app is PUBLIC. To make it private: https://dash.cloudflare.com
→ Workers & Pages → ${worker} → Domains → turn on Cloudflare Access.`);
  if (auto && !deployToken) console.log(connectSteps(account, worker, slug, branch));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`\n✗ ${e instanceof Stop || e.code?.startsWith?.('ERR_PARSE_ARGS') ? e.message : e.stack}`);
    process.exitCode = 1;
  }).finally(closePrompt);
}
