// The Git panel's data: git read in the background after something may have changed it (at most every 30 s),
// gh only when installed, signed in and allowed (at most every 5 min), each command time-boxed, and what one
// chat read kept per project so the project's other chats take it instead of running git again.
globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const el = name => props => ({ type: name, props })
const elements = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Select: el('Select'), Input: el('Input') }
const { register } = await import('../.build/crew-map.mjs')
let now = Date.parse('2031-01-01T12:00:00Z')
Date.now = () => now
const P = 'C:/work/game'
const STATUS = ['# branch.oid abc', '# branch.head main', '# branch.upstream origin/main', '# branch.ab +2 -1', '1 M. N... 100644 100644 100644 a b src/a.ts', '1 .M N... 100644 100644 100644 a b src/b.ts', '1 MM N... 100644 100644 100644 a b src/c.ts', 'u UU N... 1 2 3 4 a b c src/d.ts', '? notes.txt', '? tmp/x.log'].join('\n')
const LOG = ['a1b2c3d\t1924992000\tD3K1D\tClaude Crew 1.9.1: Details\' Log', 'e4f5a6b\t1924988400\tD3K1D\tREADME: badges'].join('\n')
let calls = []
let gh = { installed: true, signedIn: true }
let gitMode = 'ok'
const run = async argv => {
  calls.push(argv.join(' '))
  const [cmd, ...rest] = argv
  const a = rest.join(' ')
  if (cmd === 'git') {
    if (gitMode === 'missing') return { exitCode: -1, stdout: '', stderr: 'spawn git ENOENT' }
    if (gitMode === 'none' && a.includes('status')) return { exitCode: 128, stdout: '', stderr: 'fatal: not a git repository' }
    if (a.includes('status --porcelain=v2')) return { exitCode: 0, stdout: STATUS, stderr: '' }
    if (a.includes('rev-parse --path-format=absolute --git-dir --git-common-dir --show-toplevel')) return { exitCode: 0, stdout: 'C:/work/game/.git/worktrees/me\nC:/work/game/.git\nC:/work/game/.claude/worktrees/me\n', stderr: '' }
    if (a.includes('rev-parse --path-format=absolute --git-common-dir')) return { exitCode: 0, stdout: 'C:/work/game/.git\n', stderr: '' }
    if (a.includes('stash list')) return { exitCode: 0, stdout: 'stash@{0}: WIP\nstash@{1}: WIP\n', stderr: '' }
    if (a.includes('log -n 5')) return { exitCode: 0, stdout: LOG, stderr: '' }
    if (a.includes('describe --tags')) return { exitCode: 0, stdout: 'v1.9.0\n', stderr: '' }
    if (a.includes('rev-list --count v1.9.0..HEAD')) return { exitCode: 0, stdout: '3\n', stderr: '' }
    if (a.includes('remote get-url origin')) return { exitCode: 0, stdout: 'https://someone:ghp_secret123@github.com/D3K1D/claude-crew-mods.git\n', stderr: '' }
  }
  if (cmd === 'gh') {
    if (!gh.installed) return { exitCode: -1, stdout: '', stderr: 'not found' }
    if (a === '--version') return { exitCode: 0, stdout: 'gh version 2.60.0', stderr: '' }
    if (a === 'auth token') return gh.signedIn ? { exitCode: 0, stdout: 'gho_x', stderr: '' } : { exitCode: 1, stdout: '', stderr: 'not logged in' }
    if (a.startsWith('pr view main')) return { exitCode: 0, stdout: JSON.stringify({ number: 12, title: 'Details log', state: 'OPEN', isDraft: false, reviewDecision: 'APPROVED', url: 'https://github.com/x/y/pull/12' }), stderr: '' }
    if (a.startsWith('run list')) return { exitCode: 0, stdout: JSON.stringify([{ workflowName: 'Tests', status: 'completed', conclusion: 'success', url: 'https://github.com/x/y/actions/runs/1', createdAt: '2031-01-01T11:00:00Z' }]), stderr: '' }
    if (a.startsWith('release view')) return { exitCode: 0, stdout: JSON.stringify({ tagName: 'v1.9.0', publishedAt: '2030-12-31T10:00:00Z', url: 'https://github.com/x/y/releases/tag/v1.9.0' }), stderr: '' }
    if (a.startsWith('repo view')) return { exitCode: 0, stdout: JSON.stringify({ isFork: true, parent: { name: 'upstream-mods', owner: { login: 'someone-else' } } }), stderr: '' }
  }
  return { exitCode: 1, stdout: '', stderr: 'unexpected' }
}
const start = async ({ store = {}, disk = new Map() } = {}) => {
  globalThis.__store.clear()
  const timers = []
  const $ = {
    command: { register: async () => {} },
    ui: { open: async () => {}, resolve: () => elements, toast: async () => {}, invalidate: () => {} },
    clock: { every: (ms, fn) => (timers.push({ ms, fn }), { cancel() {} }), after: () => ({ cancel() {} }) },
    fs: {
      read: async p => (disk.has(p) ? disk.get(p) : Promise.reject(new Error('none'))),
      exists: async p => disk.has(p),
      write: async (p, t) => void disk.set(p, t),
      list: async () => [],
    },
    store: { get: async k => store[k], set: async (k, v) => void (store[k] = v) },
    session: { cwd: async () => `${P}/.claude/worktrees/me`, id: async () => 'cli-g' },
    env: { get: async n => ({ USERPROFILE: 'C:/home', OS: 'Windows_NT' })[n] },
    state: { get: async () => ({ value: [] }) },
    process: { run: argv => run(argv) },
    tool: { check: async () => ({ decision: 'ask' }), call: async () => ({}) },
  }
  const regs = []
  register((ev, m, fn) => { regs.push({ ev, m: fn ? m : {}, fn: fn ?? m }); return { catch() {} } }, {})
  const fire = (ev, e, bottom) => {
    const mine = regs.filter(r => r.ev === ev && Object.entries(r.m).every(([k, v]) => (v instanceof RegExp ? typeof e[k] === 'string' && v.test(e[k]) : e[k] === v)))
    const go = i => (i < mine.length ? mine[i].fn($, e, x => go(i + 1, x)) : bottom(e))
    return go(0)
  }
  await fire('session.start', {}, async () => ({}))
  await tick()
  const tickGit = async () => {
    for (const t of timers.filter(t => t.ms === 5000)) t.fn()
    await tick()
    await tick()
  }
  return { fire, disk, store, tickGit }
}
const tick = () => new Promise(r => setTimeout(r, 30))
const sharedOf = disk => {
  const k = [...disk.keys()].find(p => p.startsWith('C:/home/.claude/crew-map/git/'))
  return k ? JSON.parse(disk.get(k)) : undefined
}
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }

try {
  const disk = new Map([[`${P}/package.json`, JSON.stringify({ name: 'game', version: '2.4.0' })]])
  let s = await start({ disk })
  calls = []
  await s.tickGit()
  const sh = sharedOf(disk)
  const g = sh?.git
  check('git read in the background: branch, upstream, ahead and behind', g?.git === 'ok' && g.branch === 'main' && g.upstream === 'origin/main' && g.ahead === 2 && g.behind === 1, JSON.stringify(g)?.slice(0, 300))
  check('...staged, changed, untracked and in conflict', g?.staged === 2 && g.changed === 2 && g.untracked === 2 && g.conflicts === 1, JSON.stringify({ s: g?.staged, c: g?.changed, u: g?.untracked, x: g?.conflicts }))
  check('...a worktree, its stashes, the last commits', g?.worktree === 'me' && g.stashes === 2 && g.commits?.length === 2 && g.commits[0].sha === 'a1b2c3d' && g.commits[0].subject.startsWith('Claude Crew 1.9.1') && g.commits[0].at === 1924992000000)
  check('...the latest tag and commits since, and the project version', g?.tag === 'v1.9.0' && g.sinceTag === 3 && g.version?.file === 'package.json' && g.version.value === '2.4.0', JSON.stringify({ t: g?.tag, n: g?.sinceTag, v: g?.version }))
  check("...origin without its user or token, and its GitHub owner/name", g?.origin === 'https://github.com/D3K1D/claude-crew-mods.git' && g.repo === 'D3K1D/claude-crew-mods' && !JSON.stringify(sh).includes('ghp_secret'), g?.origin)
  check('every command time-boxed and run in the project folder', calls.filter(c => c.startsWith('git ')).every(c => c.startsWith(`git -C ${P}/.claude/worktrees/me `)), calls.join(' | ').slice(0, 300))
  const hub = sh?.hub
  check('gh signed in (on by default): the pull request and its review, the latest CI run, release and fork parent', hub?.gh === 'ok' && hub.pr?.number === 12 && hub.pr.review === 'APPROVED' && hub.ci?.conclusion === 'success' && hub.release?.tag === 'v1.9.0' && hub.parent === 'someone-else/upstream-mods', JSON.stringify(hub)?.slice(0, 300))
  check('...signed-in checked without the network (gh auth token)', calls.includes('gh auth token') && !calls.some(c => c.startsWith('gh auth status')))

  // ── Only after a change, at most every 30 s; GitHub at most every 5 min, and right after a commit or push ──
  calls = []
  now += 5_000
  await s.tickGit()
  check('nothing changed: git is not run again', !calls.length, calls.join(' | '))
  await s.fire('tool.call', { tool: 'Bash', tool_use_id: 'b0', command: 'git status' }, async () => ({ text: 'ok' }))
  await s.tickGit()
  check('a git command ran, but under 30 s since the last read: not yet', !calls.some(c => c.includes('status --porcelain')))
  now += 26_000
  await s.tickGit()
  check('...30 s on: read again (GitHub not: no commit, 5 min not up)', calls.some(c => c.includes('status --porcelain=v2')) && !calls.some(c => c.startsWith('gh ')), calls.join(' | ').slice(0, 300))
  calls = []
  await s.fire('tool.call', { tool: 'Bash', tool_use_id: 'b1', command: 'git commit -m "x" && git push' }, async () => ({ text: 'ok' }))
  now += 31_000
  await s.tickGit()
  check('a commit or push: git and GitHub read again', calls.some(c => c.includes('status --porcelain=v2')) && calls.some(c => c.startsWith('gh pr view')), calls.join(' | ').slice(0, 300))
  calls = []
  now += 5 * 60_000
  await s.tickGit()
  check('5 minutes on: GitHub again (git not: nothing changed)', calls.some(c => c.startsWith('gh run list')) && !calls.some(c => c.includes('status --porcelain')), calls.join(' | ').slice(0, 300))
  calls = []
  await s.fire('tool.call', { tool: 'Edit', tool_use_id: 'e1', file_path: `${P}/src/a.ts`, old_string: 'a', new_string: 'b' }, async () => ({ text: 'ok' }))
  now += 31_000
  await s.tickGit()
  check('a file edited: git read again', calls.some(c => c.includes('status --porcelain=v2')))
  calls = []
  await s.fire('turn.complete', { reason: 'answer', answer: 'ok', durationMs: 1, isAborted: false, turnId: 'T' }, async () => ({ text: 'ok' }))
  now += 31_000
  await s.tickGit()
  check('a turn ended: git read again (30 s on)', calls.some(c => c.includes('status --porcelain=v2')), calls.join(' | ').slice(0, 200))

  // ── The Git tab: Branch, Changes (its files open their diff), Commits, Version, Remote, GitHub ──
  await tick()
  await tick()
  globalThis.__store.set('crew', { ...globalThis.__store.get('crew'), pane: { tab: 'git', top: 0 } })
  const tree = await s.fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'terminal', props: { bodyColumns: 140, scroll: { bodyRows: 80 } }, viewport: { columns: 140 } }, async () => ({}))
  const said = JSON.stringify(tree)
  check('the Git tab: its sections', ['Branch', 'Changes', 'Commits', 'Version', 'Remote', 'GitHub'].every(t => said.includes(`"${t}"`)) && said.includes('Git ✕'), said.slice(0, 200))
  check('...the branch, its upstream, ↑ to push and ↓ to pull', said.includes('origin/main') && said.includes('↑2 to push') && said.includes('↓1 to pull'))
  check('...the folder: a worktree, from its end', /"folder *"/.test(said) && said.includes('worktree · …/worktrees/me') && !/"checkout *"/.test(said))
  check('...origin as host/owner/repo (no https:// or .git), its address only on hover', said.includes('"github.com/D3K1D/claude-crew-mods"') && !said.includes('"https://github.com/D3K1D/claude-crew-mods.git"'))
  check('...the files by state, conflicts first', said.indexOf('src/d.ts') < said.indexOf('src/a.ts') && said.includes('notes.txt'))
  check('...the commits, the tag with commits since, the project version', said.includes('a1b2c3d') && said.includes('3 commits since') && said.includes('2.4.0'))
  check('...the pull request with its review, CI, the release', said.includes('#12 Details log') && said.includes('approved') && said.includes('✓ CI') && said.includes('v1.9.0'))
  // Refresh now: "reading…" at once, then "read just now" once git is read again.
  const gitTab = () => s.fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'terminal', props: { bodyColumns: 140, scroll: { bodyRows: 80 } }, viewport: { columns: 140 } }, async () => ({}))
  const kidsOf = x => (x && typeof x === 'object' ? (x.children ?? x.props?.children ?? []) : [])
  const textOf = x => (typeof x === 'string' ? x : kidsOf(x).map(textOf).join(''))
  const findAll = (x, pred, out = []) => (x && typeof x === 'object' ? (pred(x) && out.push(x), kidsOf(x).forEach(c => findAll(c, pred, out)), out) : out)
  const refresh = findAll(tree, x => x.type === 'Button' && textOf(x).trim() === 'Refresh now')[0]
  check('...Refresh now at the end', !!refresh)
  now += 1_000
  calls = []
  await refresh?.props?.onPress?.()
  await tick()
  let rt = JSON.stringify(await gitTab())
  check('Refresh now pressed: "reading…" beside it at once', rt.includes('· reading…'), rt.match(/.{0,60}Refresh now.{0,60}/)?.[0])
  now += 5_000
  await s.tickGit()
  rt = JSON.stringify(await gitTab())
  check('...git read again, then "read just now"', calls.some(c => c.includes('status --porcelain=v2')) && rt.includes("· read just now") && !rt.includes("reading…"), `${calls.length} ${(rt.match(/.{0,30}(read|reading).{0,40}/g) ?? []).join(" ~ ")}`)
  now += 3 * 60_000
  rt = JSON.stringify(await gitTab())
  check('...and later, how long ago', rt.includes('· read 3m ago'), rt.match(/.{0,60}Refresh now.{0,80}/)?.[0])
  // A read that fails (git timed out, say): what was known stays, and the note says so, as of the last read.
  const lastRead = new Date(now - 3 * 60_000).toTimeString().slice(0, 5)
  const keepMode = gitMode
  gitMode = 'missing'
  await refresh?.props?.onPress?.()
  await s.tickGit()
  rt = JSON.stringify(await gitTab())
  check('...a press whose read fails at once still shows "reading…" a moment', rt.includes('· reading…') && !rt.includes("couldn't read"), rt.match(/.{0,60}Refresh now.{0,80}/)?.[0])
  now += 2_000
  rt = JSON.stringify(await gitTab())
  check('...a read that fails: "couldn’t read · as of" the last good read, what was known still shown', rt.includes(`· couldn't read · as of ${lastRead}`) && rt.includes('a1b2c3d') && !rt.includes('reading…'), rt.match(/.{0,60}Refresh now.{0,80}/)?.[0])
  gitMode = keepMode
  now += 31_000
  await refresh?.props?.onPress?.()
  await s.tickGit()
  now += 2_000
  rt = JSON.stringify(await gitTab())
  check('...and read again when it works: "read just now"', rt.includes('· read just now') && !rt.includes("couldn't read"), rt.match(/.{0,60}Refresh now.{0,80}/)?.[0])

  // ── GitHub off in Settings, gh signed out, gh missing ──
  gh = { installed: true, signedIn: true }
  const d2 = new Map()
  s = await start({ disk: d2, store: { github: false } })
  calls = []
  await s.tickGit()
  check('GitHub switched off: no network call, and it says so', sharedOf(d2)?.hub === undefined && !calls.some(c => /^gh (pr|run|release|repo) /.test(c)), calls.join(' | ').slice(0, 300))
  gh = { installed: true, signedIn: false }
  const d3 = new Map()
  s = await start({ disk: d3 })
  calls = []
  await s.tickGit()
  check('gh signed out: off by default, says signed-out, no network call', sharedOf(d3)?.hub?.gh === 'signed-out' && !calls.some(c => /^gh (pr|run|release|repo) /.test(c)))
  gh = { installed: false, signedIn: false }
  const d4 = new Map()
  s = await start({ disk: d4 })
  await s.tickGit()
  check('no gh: says missing', sharedOf(d4)?.hub?.gh === 'missing')

  // ── Another chat of the project read it just now: taken, not run again ──
  gh = { installed: true, signedIn: true }
  const d5 = new Map()
  const fresh = { root: P, git: { at: now + 1, git: 'ok', branch: 'shared-branch', commits: [] }, hub: { at: now + 1, gh: 'ok' } }
  d5.set('placeholder', '')
  s = await start({ disk: d5 })
  // (Its shared file, written by another chat a moment ago.)
  const key = 'C:/home/.claude/crew-map/git/'
  for (const p of [...d5.keys()]) if (p.startsWith(key)) d5.delete(p)
  calls = []
  const pathOf = async () => { await s.tickGit(); return [...d5.keys()].find(p => p.startsWith(key)) }
  const p5 = await pathOf()
  d5.set(p5, JSON.stringify(fresh))
  s = await start({ disk: d5 })
  calls = []
  now += 1
  await s.tickGit()
  check("another chat's fresh read of the project: taken, git not run", JSON.parse(d5.get(p5)).git.branch === 'shared-branch' && !calls.some(c => c.includes('status --porcelain=v2')), calls.join(' | ').slice(0, 200))

  // ── Not a repository; no git ──
  gitMode = 'none'
  const d6 = new Map()
  s = await start({ disk: d6 })
  await s.tickGit()
  check('a folder outside any repository: says so, and no gh', sharedOf(d6)?.git?.git === 'none' && sharedOf(d6)?.hub === undefined)
  gitMode = 'missing'
  const d7 = new Map()
  s = await start({ disk: d7 })
  await s.tickGit()
  check('no git on this computer: says missing', sharedOf(d7)?.git?.git === 'missing')
} catch (err) {
  check(`no crash: ${String(err?.stack ?? err).slice(0, 400)}`, false)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
