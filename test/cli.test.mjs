// Runs the real command against a fake GitHub, npm and Wrangler. No accounts used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'bin/cli.js');

function world(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  for (const d of ['bin', 'hub/friend', 'work']) fs.mkdirSync(path.join(base, d), { recursive: true });
  const log = path.join(base, 'log');
  fs.writeFileSync(log, '');
  const tool = (name, body) => fs.writeFileSync(path.join(base, 'bin', name), `#!${process.execPath}
const fs=require('fs'),path=require('path'),cp=require('child_process');const a=process.argv.slice(2),B=${JSON.stringify(base)};
fs.appendFileSync(B+'/log',${JSON.stringify(name)}+' '+a.join(' ')+'\\n');${body}`, { mode: 0o755 });
  tool('gh', `
if(a[0]==='--version')process.exit(0);
if(a.join(' ')==='api -i user'){console.log('HTTP/2.0 200 OK\\r\\nX-Oauth-Scopes: repo, workflow\\r\\n\\r\\n'+JSON.stringify({login:'friend',id:7}));process.exit(0)}
const repo=(s)=>JSON.stringify({default_branch:'main',permissions:{push:!fs.existsSync(B+'/readonly')},full_name:s});
if(a[1]==='user/repos'){const n=a[3].split('=')[1];fs.appendFileSync(B+'/log','created '+n+' '+a[5]+'\\n');cp.execFileSync('git',['init','-q','--bare','-b','main',B+'/hub/friend/'+n+'.git']);console.log(repo(n));process.exit(0)}
if(a[0]==='api'&&fs.existsSync(B+'/cloud')){console.error('gh: GitHub access to this repository is not enabled for this session. (HTTP 403)');process.exit(1)}
if(a[0]==='api'){const s=a[1].replace('repos/','');if(fs.existsSync(B+'/hub/'+s+'.git')){console.log(repo(s));process.exit(0)}console.error('gh: Not Found (HTTP 404)');process.exit(1)}
if(a[0]==='secret'){fs.appendFileSync(B+'/log','secret '+a[2]+'='+fs.readFileSync(0,'utf8')+'\\n');process.exit(0)}
process.exit(1);`);
  tool('npm', `
if(a[0]==='install'){const d='node_modules/wrangler/bin';fs.mkdirSync(d,{recursive:true});fs.copyFileSync(B+'/bin/wrangler',d+'/wrangler.js');fs.writeFileSync('package-lock.json','{}');}
if(a[0]==='run'&&fs.existsSync(B+'/faildeploy'))process.exit(1);`);
  tool('wrangler', `
if(a[0]==='login'){console.log('LINK');fs.rmSync(B+'/signedout');process.exit(0)}
if(a[0]==='whoami'){if(fs.existsSync(B+'/signedout')){console.log('{"loggedIn":false}');process.exit(1)}console.log(JSON.stringify({loggedIn:true,accounts:JSON.parse(fs.existsSync(B+'/accounts')?fs.readFileSync(B+'/accounts','utf8'):'[{"id":"acc1","name":"Mine"}]')}));process.exit(0)}
if(a[0]==='deployments'){if(fs.existsSync(B+'/taken')){console.log('[]');process.exit(0)}console.error('Worker does not exist [code: 10007]');process.exit(1)}
if(a[1]==='create'){const f='wrangler.jsonc';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/0{8}-[0-]+/,'11111111-2222-3333-4444-555555555555'));}`);
  const env = {
    ...process.env, PATH: `${base}/bin${path.delimiter}${process.env.PATH}`, HOME: base,
    GIT_CONFIG_GLOBAL: path.join(base, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
  };
  for (const k of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) delete env[k];
  for (const k of Object.keys(env)) if (/^GIT_(AUTHOR|COMMITTER|CONFIG_(COUNT|KEY|VALUE))/.test(k)) delete env[k];
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, `[url "file://${base}/hub/"]\n\tinsteadOf = https://github.com/\n[remote "x"]\n`);
  const git = (...args) => execFileSync('git', args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return {
    base, env, git, app: (n) => path.join(base, 'work', n),
    flag: (n, v = '') => fs.writeFileSync(path.join(base, n), v),
    unflag: (n) => fs.rmSync(path.join(base, n)),
    log: () => fs.readFileSync(log, 'utf8'),
    pushed: (n) => git('-C', `${base}/hub/friend/${n}.git`, 'ls-tree', '-r', '--name-only', 'main').trim().split('\n'),
    repo(n, files = {}) {
      const bare = `${base}/hub/friend/${n}.git`;
      git('init', '-q', '--bare', '-b', 'main', bare);
      if (!Object.keys(files).length) return;
      const tmp = path.join(base, `seed-${n}`);
      git('clone', '-q', bare, tmp);
      for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), text); }
      git('-C', tmp, 'add', '-A');
      git('-C', tmp, '-c', 'user.name=s', '-c', 'user.email=s@example.com', 'commit', '-qm', 'seed');
      git('-C', tmp, 'push', '-q', 'origin', 'HEAD:main');
    },
    run(args, extra = {}) {
      const r = spawnSync(process.execPath, [CLI, ...args], { cwd: path.join(base, 'work'), env: { ...env, ...extra }, encoding: 'utf8', input: '' });
      return { code: r.status, out: r.stdout + r.stderr };
    },
  };
}

test('a new app gets a private repo, a database and a deploy', (t) => {
  const w = world(t);
  const r = w.run(['--new', 'My_App', '--yes']);
  assert.equal(r.code, 0, r.out);
  assert.match(w.log(), /created My_App private=true/);
  assert.match(w.log(), /wrangler d1 create my-app-db --binding DB/);
  assert.match(w.log(), /npm run deploy/);
  const files = w.pushed('My_App');
  for (const f of ['.gitignore', 'AGENTS.md', 'README.md', 'src/index.js', 'public/index.html', 'migrations/0001_init.sql', 'wrangler.jsonc']) assert.ok(files.includes(f), f);
  assert.ok(!files.some((f) => /node_modules|deploy\.yml|bin\/cli/.test(f)), files.join());
  assert.match(fs.readFileSync(path.join(w.app('My_App'), 'wrangler.jsonc'), 'utf8'), /"name": "my-app"[\s\S]*11111111/);
  assert.match(w.git('-C', w.app('My_App'), 'log', '-1', '--format=%ae'), /7\+friend@users\.noreply/);
});

test('--public is honoured', (t) => {
  const w = world(t);
  assert.equal(w.run(['--new', 'site', '--public', '--yes']).code, 0);
  assert.match(w.log(), /created site private=false/);
});

test('an existing repo keeps its own files', (t) => {
  const w = world(t);
  w.repo('mine', { 'README.md': 'hello', '.gitignore': 'dist' });
  const r = w.run(['--repo', 'https://github.com/friend/mine', '--yes']);
  assert.equal(r.code, 0, r.out);
  assert.equal(fs.readFileSync(path.join(w.app('mine'), 'README.md'), 'utf8'), 'hello');
  assert.match(fs.readFileSync(path.join(w.app('mine'), '.gitignore'), 'utf8'), /^dist\nnode_modules\//);
  assert.doesNotMatch(w.log(), /created/);
});

test('an existing empty repo works', (t) => {
  const w = world(t);
  w.repo('blank');
  const r = w.run(['--repo', 'friend/blank', '--yes']);
  assert.equal(r.code, 0, r.out);
  assert.ok(w.pushed('blank').includes('src/index.js'));
});

test('a repo with its own app or Cloudflare setup is left alone', (t) => {
  const w = world(t);
  w.repo('node', { 'package.json': '{}' });
  w.repo('pages', { 'wrangler.toml': 'name="x"' });
  for (const n of ['node', 'pages']) {
    const r = w.run(['--repo', `friend/${n}`, '--yes']);
    assert.equal(r.code, 1);
    assert.match(r.out, /[Nn]othing was changed/);
  }
  assert.doesNotMatch(w.log(), /d1 create|npm/);
});

test('after a failed deploy the same command continues, without a second database', (t) => {
  const w = world(t);
  w.flag('faildeploy');
  assert.equal(w.run(['--new', 'again', '--yes']).code, 1);
  w.unflag('faildeploy');
  const r = w.run(['--new', 'again', '--yes']);
  assert.equal(r.code, 0, r.out);
  assert.equal(w.log().match(/d1 create/g).length, 1);
  assert.equal(w.log().match(/created again/g).length, 1);
  assert.ok(w.pushed('again').includes('wrangler.jsonc'));
});

test('auto-deploy saves the secrets and the workflow without printing the token', (t) => {
  const w = world(t);
  const r = w.run(['--new', 'auto', '--auto-deploy', '--yes'], { CLOUDFLARE_API_TOKEN: 'cf-test-token' });
  assert.equal(r.code, 0, r.out);
  assert.match(w.log(), /secret CLOUDFLARE_API_TOKEN=cf-test-token/);
  assert.match(w.log(), /secret CLOUDFLARE_ACCOUNT_ID=acc1/);
  assert.doesNotMatch(r.out + w.log().replace(/^secret .*$/gm, ''), /cf-test-token/);
  assert.ok(w.pushed('auto').includes('.github/workflows/deploy.yml'));
  assert.match(fs.readFileSync(path.join(w.app('auto'), '.github/workflows/deploy.yml'), 'utf8'), /branches: \["main"\]/);
});

test('it refuses the template itself, taken names, read-only repos and unclear accounts', (t) => {
  const w = world(t);
  assert.match(w.run(['--repo', 'bhojnikhil/cloudflare-starter', '--yes']).out, /is the template itself/);
  assert.match(w.run(['--yes']).out, /Say which repository/);
  assert.match(w.run(['--repo', 'friend/nope', '--yes']).out, /doesn't exist/);
  w.repo('here');
  assert.match(w.run(['--new', 'here', '--yes']).out, /already exists/);
  w.flag('readonly');
  assert.match(w.run(['--repo', 'friend/here', '--yes']).out, /can't push/);
  w.unflag('readonly');
  w.flag('accounts', '[{"id":"a","name":"A"},{"id":"b","name":"B"}]');
  assert.match(w.run(['--new', 'two', '--yes']).out, /--account/);
  assert.equal(w.run(['--new', 'two', '--yes', '--account', 'b']).code, 0);
  w.flag('taken');
  const r = w.run(['--new', 'shop', '--yes', '--account', 'b']);
  assert.match(r.out, /already has an app called "shop"/);
  assert.doesNotMatch(w.log(), /d1 create shop-db/);
});

test('a cloud session gets steps it can follow, and nothing is created', (t) => {
  const w = world(t);
  w.flag('cloud');
  const r = w.run(['--new', 'phone', '--yes']);
  assert.equal(r.code, 1);
  assert.match(r.out, /isn't connected to friend\/phone[\s\S]*--repo friend\/phone/);
  assert.doesNotMatch(w.log(), /created/);
});

test('signed out of Cloudflare: it shows a sign-in link and carries on, with no API key', (t) => {
  const w = world(t);
  w.flag('signedout');
  const r = w.run(['--new', 'link', '--yes']);
  assert.equal(r.code, 0, r.out);
  assert.match(w.log(), /wrangler login --device --browser=false --scopes account:read user:read workers_scripts:write d1:write/);
  assert.match(r.out, /LINK/);
});

test('without a token it ends with the steps to connect GitHub, and adds no workflow or secret', (t) => {
  const w = world(t);
  const r = w.run(['--new', 'plain', '--yes']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /ONE STEP LEFT[\s\S]*view\/plain\/production\/settings[\s\S]*friend\/plain[\s\S]*npm run deploy[\s\S]*D1: Edit/);
  assert.doesNotMatch(w.log(), /secret set/);
  assert.ok(!w.pushed('plain').includes('.github/workflows/deploy.yml'));
  const off = world(t).run(['--new', 'plain', '--no-auto-deploy', '--yes']);
  assert.equal(off.code, 0, off.out);
  assert.doesNotMatch(off.out, /ONE STEP LEFT/);
});
