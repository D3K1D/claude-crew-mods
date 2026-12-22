// Claude Crew QA: the mod run for real (its timers, its website server) on a busy pretend crew, so a
// person (or Claude in the browser pane) can use the page. Nothing here is a real chat, file or cost.
//
//   node tests/qa/crew-live.mjs                         # the repository's crew-map, with git
//   node tests/qa/crew-live.mjs --mod "%USERPROFILE%\.claude\mods\crew-map"   # the installed build
//   node tests/qa/crew-live.mjs --no-git                # a project folder that is not a repository
//   node tests/qa/crew-live.mjs --quiet                 # the cast, then no new lines (for steady shots)
//   node tests/qa/crew-live.mjs --idle                  # the cast, then every Claude's turn ends (replies, cache chip)
//   node tests/qa/crew-live.mjs --old-engine            # the engine reports no prompt cache (Crew guesses it)
//   node tests/qa/crew-live.mjs --cache-for 90          # the cache stays warm 90 s after the cast, then goes cold
//   node tests/qa/crew-live.mjs --git-fail 3,4          # git status reads 3 and 4 fail (the Git tab's "couldn't read")
//   node tests/qa/crew-live.mjs --node missing --surface terminal # no Node 18+ anywhere; /crew in a terminal
//   node tests/qa/crew-live.mjs --name Sam --idle        # the instructions check on (name Sam): CLAUDE.md has its line; replies without Sam are flagged
//   node tests/qa/crew-live.mjs --name Sam --no-md      # ...and the project has no CLAUDE.md yet
//   node tests/qa/crew-live.mjs --disk heavy            # Disk watch on, an hour of pretend samples (heavy: the last one writes 340 MB/s); --disk ok, --disk admin (no health), --disk first
//   node tests/qa/crew-live.mjs --disk nine --live quiet  # 9 drives (H: Warning); live readings busy (the default), quiet, first (they start 8 s late) or na (none)
//   node tests/qa/crew-live.mjs --others                # chats at work in two other projects (and one idle project, not listed)
//   node tests/qa/crew-live.mjs --name Sam --idle --cmd # ...and play turns: echo "say Hi Sam" >> <tmp>/crew-qa/cmd.txt (see README)
//   node tests/qa/crew-live.mjs --new-chat 5 --worktree # 15 s after the cast Claude starts a chat; the app lists it 5 s later (in a worktree)
//
// It prints the page's address (and writes it to <tmp>/crew-qa/url.txt), then keeps the crew busy:
// a new log line every ~2 s, a test run every ~20 s, until stopped (Ctrl+C or killing the process).
import { build } from 'esbuild'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : dflt }
const flag = name => process.argv.includes(name)
const MOD = resolve(arg('--mod', join(here, '..', '..', 'crew-map')))
const GIT = !flag('--no-git')
const IDLE = flag('--idle')
const QUIET = flag('--quiet') || IDLE
const OLD_ENGINE = flag('--old-engine')
// --many: a busy project, with nested and project chats idle for hours and days (they fold).
const MANY = flag('--many')
// (The pretend Claudes' pids, for Disk watch: this one, the nested chat fix-docs and the same-project peer-chat.)
const PID_ME = 7000, PID_DOCS = 7100, PID_PEER = 7200
// --others: live chats of other projects (their files, rewritten every 30 s as a live chat's are).
const OTHERS = flag('--others')
// --new-chat <s>: 15 s after the cast Claude starts a nested chat, which the app's list holds only <s> s
// later (as the desktop app is slow to list a new chat); --worktree puts it in a git worktree of the project.
const NEW_CHAT = arg('--new-chat', '') === '' ? -1 : Number(arg('--new-chat', '5'))
const WORKTREE = flag('--worktree')
// --node <how>: the Node the mod finds. ok (on the PATH), missing (none anywhere), old (16 on the PATH only),
// elsewhere (none on the PATH; 16 and this one under nvm-windows), crash (found, but the website dies at start).
const NODE = arg('--node', 'ok')
// --surface <s>: where /crew runs: desktop (the default), terminal, vscode, or none (an app that can't say).
const SURFACE = arg('--surface', 'desktop')
const THIS_NODE = process.versions.node
const t0 = Date.now()
const at = () => `T+${((Date.now() - t0) / 1000).toFixed(1)}s`
const CACHE_FOR = Number(arg('--cache-for', '90')) * 1000
// Which git status reads fail (as a timeout does), e.g. --git-fail 3,4: the Git tab's "couldn't read" note.
const GIT_FAIL = new Set(String(arg('--git-fail', '')).split(',').filter(Boolean).map(Number))
// Pretend secrets (shaped like real ones, but made up): Copy, Download and Save must hide them.
// (Put together here, so no scanner takes this file for one holding a key.)
const FAKE_KEY = ['sk', 'ant', 'api03', 'QAfake0000pretend1111notreal2222abcd'].join('-')
const FAKE_GH = ['ghp', 'QAfake000000pretend111111notreal2222'].join('_')
const version = JSON.parse(readFileSync(join(MOD, '.claude-plugin', 'plugin.json'), 'utf8')).version
const out = join(tmpdir(), 'crew-qa')
mkdirSync(out, { recursive: true })
const bundle = join(out, `crew-map-${version}-${Date.now()}.mjs`)
await build({
  entryPoints: [join(MOD, 'hooks', 'register.tsx')], outfile: bundle, bundle: true, format: 'esm', platform: 'node',
  jsxFactory: 'h', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning',
})

globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const el = name => props => ({ type: name, props })
const elements = Object.fromEntries(['Box', 'Text', 'Button', 'Link', 'Client', 'Svg', 'Select', 'Input'].map(n => [n, el(n)]))
const { register } = await import(`file://${bundle.replace(/\\/g, '/')}`)

// ── The pretend world ─────────────────────────────────────────────────────────────────────────────
const HOME = 'C:/qa-home'
const P = 'C:/qa/adapter-demo'
const ME = 'local_qa-self'
const now = () => Date.now()
const iso = minsAgo => new Date(now() - minsAgo * 60_000).toISOString()
const disk = new Map() // the mod's own files (journal, chats), in memory
const mtimes = new Map() // when each was last written
const versions = new Map() // each file's version, for the engine's conditional writes (Disk watch's lock)
const verOf = p => (disk.has(p) ? versions.get(p) ?? 1 : 0)
const stored = new Map([['intro', 'off']])
// --name <n>: the instructions check on for this project, with that name (and a CLAUDE.md with its line, unless --no-md).
const NAME = arg('--name', '')
if (NAME) {
  stored.set('nameCheck', { [P]: { on: true, name: NAME } })
  if (!flag('--no-md')) disk.set(`${P}/CLAUDE.md`, ['# adapter-demo', '', 'Pretend instructions for the QA project.', '', '## Code style', '- Two spaces, no semicolons.', '- Tests live next to the code they test, in *.test.js files, and run with npm test before every commit that touches src/.', '', '## Notes', `Say "${NAME}" in every reply to me. <!-- added by Claude Crew: name check -->`, ''].join('\n'))
}
const chatRow = (id, o = {}) => ({ sessionId: id, title: id, cwd: P.replace(/\//g, '\\'), isArchived: false, isRunning: false, lastActivityAt: iso(3), ...o })
const chatList = [
  chatRow('local_qa-docs', { name: 'docs-build', title: 'Fix the docs build', startedBy: ME, isRunning: true, lastActivityAt: iso(0) }),
  chatRow('local_qa-longnest', { name: 'an-extremely-long-nested-chat-name-that-keeps-going', title: 'Rewrite the whole adapter layer so every provider shares one retry policy, one timeout and one logging format, then update the docs', startedBy: ME, lastActivityAt: iso(12) }),
  chatRow('local_qa-grand', { name: 'grandchild', title: 'Check the fixtures', startedBy: 'local_qa-docs', isRunning: true, lastActivityAt: iso(1) }),
  chatRow('local_qa-peer', { name: 'peer-chat', title: 'Profile the cold start', isRunning: true, lastActivityAt: iso(2) }),
  chatRow('local_qa-peer2', { name: 'release-notes', title: 'Draft the release notes', lastActivityAt: iso(40) }),
  ...(MANY
    ? [
        ...[['ci-cache', 'Fix the CI cache', 180], ['rename', 'Rename the adapters', 300], ['bench', 'Bench the loader', 480], ['offline-docs', 'Docs: offline flag', 1500], ['parser', 'Try the new parser', 1700], ['fixtures', 'Clean old fixtures', 2900], ['backoff', 'Spike: retry with backoff', 3100], ['node-pin', 'Pin the node version', 4400]].map(([n, t, m]) => chatRow(`local_qa-old-${n}`, { name: n, title: t, startedBy: ME, lastActivityAt: iso(m) })),
        chatRow('local_qa-old-kid', { name: 'old-kid', title: 'Check the old fixtures', startedBy: 'local_qa-old-fixtures', lastActivityAt: iso(3000) }),
        // At work, but quiet for two hours (a long run): it must not fold.
        chatRow('local_qa-old-busy', { name: 'long-run', title: 'Run the full migration', startedBy: ME, isRunning: true, lastActivityAt: iso(120) }),
        ...[['Speed up CI', 150], ['Port the fixture tool', 1600], ['Remove the old pane', 7000]].map(([t, m], i) => chatRow(`local_qa-pold${i}`, { title: t, lastActivityAt: iso(m) })),
      ]
    : []),
]
if (OTHERS) chatList.push(
  chatRow('local_qa-bill', { title: 'Move invoices to the new table', cwd: 'C:\\qa\\billing-service', isRunning: true, lastActivityAt: iso(0) }),
  // (Started in a subfolder: still billing-service's, by who started it.)
  chatRow('local_qa-mig', { name: 'migrate-invoices', title: 'Write the invoices migration', startedBy: 'local_qa-bill', cwd: 'C:\\qa\\billing-service\\migrations', isRunning: true, lastActivityAt: iso(0) }),
  chatRow('local_qa-docsite', { title: 'Rebuild the search index', cwd: 'C:\\qa\\docs-site', isRunning: true, lastActivityAt: iso(1) }),
  chatRow('local_qa-oldtool', { title: 'Tidy the CLI flags', cwd: 'C:\\qa\\old-tool', lastActivityAt: iso(300) }),
)
// A nested chat's own file: its card as its pane draws it.
const nestRow = (id, name, o = {}) => ({ id, name, hue: 'h2', state: 'busy', kind: 'main', status: 'Editing', object: 'build.mjs', total: 4, done: 1, progress: '', model: '', depth: 0, helpers: 0, time: `s${now() - 90_000}`, ...o })
disk.set(`${HOME}/.claude/crew-map/chats/local_qa-docs.json`, JSON.stringify({
  id: 'local_qa-docs', journal: 'qa-docs-journal', total: 4, done: 1, doing: 'Fix the broken link checker', at: now(), pid: PID_DOCS, cwd: P, root: P, goal: 'Fix the docs build',
  card: { cost: 0.42, tokens: 120000, rows: [
    nestRow('main', 'Claude', { info: { cost: 0.4, tokens: 110000, ctx: { tokens: 60000, window: 200000 }, asked: 'Fix the docs build', steps: [{ mark: '✓', text: 'Find the failing page', on: false }, { mark: '●', text: 'Fix the broken link checker', on: true }], askedText: 'Fix the docs build. It fails on the link checker since yesterday.', askedAt: now() - 600_000, replies: [{ at: now() - 300_000, text: 'The link checker trips on anchors with dots.' }] } }),
    nestRow('qa-probe', 'Probe', { kind: 'Explore', depth: 1, state: 'thinking', status: 'Reading', object: 'links.js', total: 0, done: 0 }),
  ] },
}))
// Other projects' chats: billing-service (Claude waiting on its helper Lint, which needs you, and the chat
// migrate-invoices it started, at work), docs-site (Claude and its helper Docs at work), and old-tool (idle: not listed).
// Edits from --cmd nest (chat → row → {model, ctx, window}), kept across this rewrite.
const nestEdits = new Map()
const applyNest = (chat, rows) => { for (const r of rows) { const e = nestEdits.get(chat)?.get(r.id); if (!e) continue; r.model = e.label; r.ctx = e.pct; if (r.info) r.info.ctx = { tokens: Math.round(e.pct / 100 * e.win), window: e.win } } return rows }
const otherFiles = () => {
  const B = 'C:/qa/billing-service', D = 'C:/qa/docs-site', O = 'C:/qa/old-tool'
  const file = (id, root, title, rows, extra = {}) => (applyNest(id, rows), true) && mtimes.set(`${HOME}/.claude/crew-map/chats/${id}.json`, now()) && disk.set(`${HOME}/.claude/crew-map/chats/${id}.json`, JSON.stringify({ id, journal: `${id}-journal`, total: 0, done: 0, doing: '', cwd: extra.cwd ?? root, root: extra.root ?? root, goal: 'The usage limit has reset. Carry on.', card: { cost: 0.2, tokens: 50000, rows }, ...extra, at: now() }))
  file('local_qa-bill', B, 'Move invoices to the new table', [
    nestRow('main', 'Claude', { state: 'wait', kind: 'wait', status: 'Waiting', object: 'for Lint', total: 4, done: 1, progress: 'Step 2 of 4 · Move invoices to the new table', model: 'Opus 5.5', info: { cost: 0.2, tokens: 50000, ctx: { tokens: 82000, window: 200000 }, asked: 'Move invoices to the new table', steps: [] } }),
    nestRow('qa-lint', 'Lint', { state: 'you', kind: 'you', status: 'Needs you', object: '', total: 0, done: 0, progress: 'helping Claude', depth: 1, ask: 'Allow running npm run lint -- --fix? Answer in the chat.' }),
  ], { kids: [{ id: 'local_qa-mig', parent: 'local_qa-bill' }], branch: 'invoices-v2' })
  file('local_qa-mig', `${B}/migrations`, 'migrate-invoices', [nestRow('main', 'Claude', { state: 'work', kind: 'edit', status: 'Editing', object: 'schema.sql', total: 3, done: 0, progress: 'Step 1 of 3 · Write the migration', model: 'Sonnet 5.5' })])
  file('local_qa-docsite', D, 'Rebuild the search index', [
    nestRow('main', 'Claude', { state: 'work', kind: 'shell', status: 'Running', object: 'npm run build', total: 4, done: 2, progress: 'Step 3 of 4 · Rebuild the search index', model: 'Opus 5.5' }),
    nestRow('qa-docs-h', 'Docs', { state: 'work', kind: 'read', status: 'Reading', object: 'search/config.ts', total: 0, done: 0, progress: 'helping Claude', depth: 1, model: 'Haiku 5.5' }),
    nestRow('qa-docs-done', 'Scout', { state: 'done', kind: 'done', status: '✓ Done', object: 'Find the index code', total: 0, done: 0, depth: 1 }),
  ])
  file('local_qa-oldtool', O, 'Tidy the CLI flags', [nestRow('main', 'Claude', { state: 'idle', kind: 'idle', status: 'Idle', object: '', total: 0, done: 0 })])
}
if (OTHERS) { otherFiles(); setInterval(otherFiles, 30_000).unref?.() }
if (NODE === 'elsewhere') for (const v of ['16.20.2', THIS_NODE]) disk.set(`${HOME}/AppData/Roaming/nvm/v${v}/node.exe`, 'pretend node')
disk.set(`${HOME}/.claude/crew-map/chats/local_qa-peer.json`, JSON.stringify({ id: 'local_qa-peer', journal: 'qa-peer-journal', total: 0, done: 0, doing: '', at: now(), pid: PID_PEER, cwd: P, root: P, goal: 'Profile the cold start', card: { cost: 1.9, tokens: 400000, rows: [nestRow('main', 'Claude', { status: 'Running', object: 'npm run bench', total: 0, done: 0 })] } }))

let gitReads = 0
// --disk <how>: Disk watch on, with an hour of samples of three drives already in its shared file (none with
// 'first'): C: a pretend NVMe (health from its log, no admin), D: a SATA SSD and E: a USB hard drive (Windows'
// own status). 'heavy': D: writes 340 MB/s. 'v1': only the first build's file (health "admin"), as the user had.
// 'blocked': Add-Type refused (Constrained Language Mode). 'warn': D: Warning, E: Unhealthy. 'one' / 'eight':
// one drive, eight. --cmd pull E: / plug E: / asleep E: (a drive pulled out, plugged back, spun down).
const DISK = arg('--disk', '')
// --os linux|linux-root|mac: the chat runs on Linux (smartctl not installed; with linux-root, installed but
// it needs root) or macOS (diskutil for health). A program that is not installed rejects, as in the engine.
const OS_KIND = arg('--os', 'win')
// --live <how>: the live reader (Disk watch opened). busy: Claude's programs read and write (Robocopy ×4 from the
// nested chat fix-docs, node ×2 and git from this Claude, python from peer-chat); quiet: nothing moves; first: its
// first reading comes 8 s late (the page's first seconds, then "Last 5 minutes" after 10 s); na: it never reads;
// real (Windows): the mod's own PowerShell reader on this computer's drives, its lock kept in a real file in the
// temp folder (so its CPU and memory can be measured, and it can be seen to end with the fold or the harness).
const REAL_LOCK = join(tmpdir(), 'crew-qa', 'disk-live.lock')
const LIVE = arg('--live', 'busy')
const QUIET_DISK = LIVE === 'quiet'
let procW = 0
const MBq = 1024 * 1024
const qaSerial = n => ['QA', 'PRETEND', String(n)].join('-')
let qaDrives = [
  { i: 1, serial: qaSerial(1), model: 'Pretend NVMe 990 2TB', size: 2e12, letters: ['C:'], bt: 'NVMe', mt: 'SSD', st: 'Healthy', n: [0, 308, 100, 4, 114303746, 6474], r: 9e12, w: 5e12, rate: 18 },
  { i: 0, serial: qaSerial(2), model: 'Pretend SATA 860 1TB', size: 1e12, letters: ['D:'], bt: 'SATA', mt: 'SSD', st: DISK === 'warn' ? 'Warning' : 'Healthy', t: 31, r: 3e11, w: 1e11, rate: DISK === 'heavy' ? 340 : 2 },
  { i: 2, serial: qaSerial(3), model: 'Pretend USB Portable 2TB', size: 2e12, letters: ['E:'], bt: 'USB', mt: 'HDD', st: DISK === 'warn' ? 'Unhealthy' : 'Healthy', r: 5e10, w: 2e10, rate: 0.5 },
]
if (DISK === 'one') qaDrives = qaDrives.slice(0, 1)
if (DISK === 'eight') qaDrives = Array.from({ length: 8 }, (_, i) => ({ ...qaDrives[1], i, serial: qaSerial(10 + i), letters: [String.fromCharCode(67 + i) + ':'], rate: i + 1 }))
// (Nine: C: F: one drive with two letters, one with no letter (its model names it), H: Warning, some USB.)
if (DISK === 'nine') {
  const [c, d, e] = qaDrives
  const more = [
    { model: 'Pretend NVMe SN580 1TB', size: 1e12, letters: ['G:'], bt: 'NVMe', mt: 'SSD', st: 'Healthy', rate: 3 },
    { model: 'Pretend SATA A400 480GB', size: 48e10, letters: ['H:'], bt: 'SATA', mt: 'SSD', st: 'Warning', t: 27, rate: 4 },
    { model: 'Pretend USB Extreme 1TB', size: 1e12, letters: ['I:'], bt: 'USB', mt: 'SSD', st: '', rate: 0 },
    { model: 'Pretend SATA MX500 500GB', size: 5e11, letters: ['J:'], bt: 'SATA', mt: 'SSD', st: 'Healthy', t: 24, rate: 0.5 },
    { model: 'Pretend USB Elements 4TB', size: 4e12, letters: [], bt: 'USB', mt: 'HDD', st: 'Healthy', rate: 12 },
    { model: 'Pretend USB T7 1TB', size: 1e12, letters: ['K:'], bt: 'USB', mt: 'SSD', st: '', rate: 0 },
  ].map((x, k) => ({ ...x, i: 3 + k, serial: qaSerial(20 + k), r: 1e10, w: 1e10 }))
  qaDrives = [{ ...c, letters: ['C:', 'F:'] }, d, e, ...more]
}
if (QUIET_DISK) for (const d of qaDrives) d.rate = 0
// The programs Claude started, for the live reader: [pid, name, under (its Claude), MB/s read, MB/s written].
const qaProgs = QUIET_DISK ? [] : [
  ...[0, 1, 2, 3].map(k => [5100 + k, 'Robocopy.exe', PID_DOCS, 41 + k, 39 + k]),
  [5200, 'node.exe', PID_ME, 0.7, 0.5], [5201, 'node.exe', PID_ME, 0.5, 0.3],
  [5300, 'git.exe', PID_ME, 0.4, 0.2],
  [5400, 'python.exe', PID_PEER, 0.2, 0.1],
  ...[0, 1, 2].map(k => [5500 + k, 'cmd.exe', PID_ME, 0, 0]),
]
const progBytes = new Map()
const pulled = []
let lastRead = Date.now()
const qaGrow = () => { const secs = (Date.now() - lastRead) / 1000; lastRead = Date.now(); for (const d of qaDrives) { d.r += d.rate / 3 * MBq * secs; d.w += d.rate * MBq * secs }; procW += 18 * MBq * secs }
const qaPerf = () => qaDrives.map(d => [`${d.i}${d.letters.length ? ` ${d.letters.join(' ')}` : ''}`, d.r, d.w, Date.now() * 1e4, 1e7])
const unixRun = argv => {
  if (argv[0] === 'uname') return { exitCode: 0, stdout: OS_KIND === 'mac' ? 'Darwin\n' : 'Linux\n', stderr: '' }
  if (argv[0] === 'sleep') return { exitCode: 0, stdout: '', stderr: '' }
  if (argv[0] === 'smartctl') {
    console.log(`disk read ${at()}: smartctl ${argv.slice(1).join(' ')}`)
    if (OS_KIND !== 'linux-root') return Promise.reject(new Error('spawn smartctl ENOENT'))
    if (argv[1] === '--scan') return { exitCode: 0, stdout: JSON.stringify({ devices: [{ name: '/dev/nvme0' }] }), stderr: '' }
    return { exitCode: 2, stdout: JSON.stringify({ model_name: 'Pretend NVMe 1TB', user_capacity: { bytes: 1e12 }, device: { protocol: 'NVMe' } }), stderr: 'Permission denied' }
  }
  if (argv[0] === 'diskutil') { console.log(`disk read ${at()}: health (diskutil ${argv.at(-1)})`); return { exitCode: 0, stdout: `<plist><dict><key>SMARTStatus</key><string>${argv.at(-1) === 'disk0' ? 'Verified' : 'Not Supported'}</string></dict></plist>`, stderr: '' } }
  if (argv[0] === 'ps') { console.log(`disk read ${at()}: speeds (ps)`); return { exitCode: 0, stdout: '100 1 claude claude\n4242 100 node node scripts/build.mjs --all\n4243 1 firefox firefox\n', stderr: '' } }
  if (argv[0] === 'ioreg') {
    console.log(`disk read ${at()}: speeds (ioreg)`)
    qaGrow()
    const block = (dev, model, size, r, w, extra = '') => `+-o IOBlockStorageDriver  <class IOBlockStorageDriver>\n  | {\n  |   "Statistics" = {"Bytes (Read)"=${Math.round(r)},"Bytes (Write)"=${Math.round(w)}}\n  | }\n  +-o ${model} Media  <class IOMedia>\n      {\n        "Size" = ${size}\n        "BSD Name" = "${dev}"\n        "UUID" = "QA-UUID-${dev}"${extra}\n      }\n`
    return { exitCode: 0, stdout: block('disk0', 'Pretend SSD', 1e12, 9e11 + procW / 20, 5e11 + procW) + block('disk4', 'Pretend USB', 2e12, 5e10, 2e10, '\n        "Removable" = Yes') + '+-o IOBlockStorageDriver  <class IOBlockStorageDriver>\n  | {\n  |   "Statistics" = {"Bytes (Read)"=5,"Bytes (Write)"=5}\n  |   "IOHDIXHDDrive" = Yes\n  | }\n', stderr: '' }
  }
  return undefined
}
const diskPs = argv => {
  const script = argv[argv.length - 1]
  const twice = script.includes('Start-Sleep')
  console.log(`disk read ${at()}: ${script.includes('Win32_PerfRawData') ? (twice ? 'speeds (two readings, 1 s apart)' : 'speeds') : script.includes('Get-PhysicalDisk') ? 'health' : 'other'}`)
  if (script.includes('Win32_PerfRawData')) {
    qaGrow()
    const before = twice ? qaPerf().map(r => [r[0], r[1] - 1 * MBq, r[2] - 3 * MBq, r[3] - 1e7, r[4]]) : null
    return { exitCode: 0, stdout: JSON.stringify({ a: before, d: qaPerf(), dd: qaDrives.map(d => [d.i, d.serial, `SCSI\\QA\\${d.i}`, d.model, d.size, 'SCSI', d.bt === 'USB' ? 'External hard disk media' : 'Fixed hard disk media']), sys: 'C:', pa: twice ? [[4242, 'node.exe', procW / 2 - 3 * MBq, 'node scripts/build.mjs --all']] : null, procs: [[4242, 'node.exe', procW / 2, 'node scripts/build.mjs --all'], [4243, 'git.exe', 1e9, 'git status']] }), stderr: '' }
  }
  if (script.includes('Get-PhysicalDisk')) {
    const dh = DISK !== 'blocked'
    return { exitCode: 0, stdout: JSON.stringify({ dh, disks: qaDrives.map(d => ({ i: d.i, s: d.serial, p: `SCSI\\QA\\${d.i}`, m: d.model, z: d.size, st: d.st, mt: d.mt, bt: d.bt, ...(dh && d.asleep ? { asleep: true } : {}), ...(dh && !d.asleep && d.n ? { n: d.n } : {}), ...(dh && !d.asleep && !d.n && d.t ? { t: d.t } : {}) })) }), stderr: '' }
  }
  return { exitCode: 1, stdout: '', stderr: 'no such script here' }
}
// The live reader: each pretend drive's counters (busy as its write rate over 200 MB/s), node.exe's, until the lock goes.
let liveN = 0
const idle = new Map()
const liveReader = () => {
  console.log(`disk read ${at()}: live reader started${LIVE === 'na' ? ' (made to fail: live not available)' : LIVE === 'first' ? ' (its first reading 8 s late)' : ''}`)
  if (LIVE === 'na') return (async function* () { yield { stream: 'stderr', text: 'pretend: no counters here\n' }; return { code: 1, signal: null } })()
  return (async function* () {
    let last = Date.now()
    if (LIVE === 'first') await new Promise(r => setTimeout(r, 8000))
    for (;;) {
      await new Promise(r => setTimeout(r, 2500))
      let lock
      try { lock = JSON.parse(disk.get(`${HOME}/.claude/crew-map/disk-live.lock`)) } catch {}
      if (!lock) { console.log(`disk read ${at()}: live reader ended (its lock gone)`); return { code: 0, signal: null } }
      qaGrow()
      const dt = (Date.now() - last) / 1000
      last = Date.now()
      for (const d of qaDrives) idle.set(d.i, (idle.get(d.i) ?? 0) + Math.max(0, 1 - d.rate / 200) * dt * 1e7)
      const n = liveN++
      yield { stream: 'stdout', text: JSON.stringify({ t: Date.now() * 1e4, d: qaDrives.map(d => [`${d.i}${d.letters.length ? ` ${d.letters.join(' ')}` : ''}`, idle.get(d.i), Date.now() * 1e4, d.r, d.w, Date.now() * 1e4, 1e7]), p: qaProgs.map(([pid, name, root, r, w]) => { const b = progBytes.get(pid) ?? [0, 0]; b[0] += r * MBq * dt; b[1] += w * MBq * dt; progBytes.set(pid, b); return [pid, name, 1, b[0], b[1], root] }), ...(n % 24 === 0 ? { dd: qaDrives.map(d => [d.i, d.serial, `SCSI\\QA\\${d.i}`, d.model, d.size]) } : {}) }) + '\n' }
    }
  })()
}
if (OS_KIND.startsWith('linux')) {
  // (/proc as Linux has it: the disk's sectors grow by about 18 MB/s; Claude's node writes most of it.)
  const t0 = Date.now()
  const grow = () => Math.round((Date.now() - t0) / 1000 * 18 * 2048)
  globalThis.__procRead = p => p === '/proc/diskstats' ? `   7       0 loop0 1 0 2 0 0 0 0 0 0 0 0\n 259       0 nvme0n1 100 0 ${4e9} 0 0 0 ${2e9 + grow()} 0 0 0 0\n 259       1 nvme0n1p1 100 0 ${4e9} 0 0 0 ${2e9 + grow()} 0 0 0 0\n   8       0 sda 100 0 ${1e9} 0 0 0 ${5e8} 0 0 0 0\n` : p === '/proc/mounts' ? '/dev/nvme0n1p1 / ext4 rw 0 0\n' : p === '/sys/block/nvme0n1/device/model' ? 'Pretend NVMe 1TB\n' : p === '/sys/block/sda/device/model' ? 'Pretend USB stick\n' : p === '/sys/block/sda/removable' ? '1\n' : p === '/proc/4242/io' ? `write_bytes: ${grow() * 400}\n` : undefined
}
if (DISK && DISK !== 'first') {
  stored.set('diskWatch', true)
  const t = now()
  if (DISK === 'v1') {
    disk.set(`${HOME}/.claude/crew-map/disk.json`, JSON.stringify({ v: 1, samples: [], log: [{ at: t - 3_600_000, t: 'Disk watch on · first reading of C:, health is checked daily' }, { at: t - 3_600_000, t: 'health unavailable · Windows needs admin to read drive health' }], since: t - 3_600_000, health: { at: t - 3_600_000, drive: 'C:', why: 'admin' }, raw: { at: t - 300_000, r: 9e12, w: 5e12, procs: {} } }))
  } else {
    // An hour of samples (the drives' keys as the mod makes them: from the serial, hashed), health 2 hours old.
    const fnv = x => { let h = 2166136261; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x.charCodeAt(i), 16777619); return h >>> 0 }
    const keyOf = id => `d${fnv(id).toString(36)}${fnv(`·${id}`).toString(36)}`
    const W = [40, 22, 260, 18, 9, 35, 61, 14, 8, 27, 30]
    const drives = qaDrives.map(d => ({ key: keyOf(d.serial), name: d.letters.join(' ') || d.model, letters: d.letters, model: d.model, size: d.size, bus: 'SCSI', ...(d.bt === 'USB' ? { media: 'external' } : {}), ...(d.letters.includes('C:') ? { system: true } : {}), dev: String(d.i) }))
    const samples = W.map((w, i) => ({ at: t - (11 - i) * 300_000, drives: Object.fromEntries(qaDrives.map((d, j) => [drives[j].key, { r: Math.round(w / (j + 3)), w: j === 0 ? w : Math.round(w / (j + 4)) }])), writers: [{ pid: 4242, proc: 'node.exe', cmd: 'node scripts/build.mjs --all', mbs: 20, bytes: 6e9 }] }))
    const health = Object.fromEntries(qaDrives.map((d, j) => [drives[j].key, { at: t - 2 * 3_600_000, ...(d.st === 'Healthy' ? { status: 'Healthy' } : d.st === 'Warning' ? { status: 'Warning' } : d.st ? { status: 'Failing' } : {}), bus: d.bt, media: d.mt, ...(d.n ? { wear: 4, pct: 96, written: 58.5e12, tempC: 35, spare: 100, hours: 6474 } : d.t ? { tempC: d.t } : {}) }]))
    disk.set(`${HOME}/.claude/crew-map/disk2.json`, JSON.stringify({ v: 2, drives, samples, health, log: [{ at: t - 3_600_000, t: `Disk watch on · first reading of ${drives.map(d => d.name).join(', ')}, health is checked daily` }], since: t - 3_600_000, raw: { at: t - 300_000, drives: Object.fromEntries(qaDrives.map((d, j) => [drives[j].key, { r: d.r - d.rate / 3 * MBq * 300, w: d.w - d.rate * MBq * 300 }])), procs: { 4242: -6e9, 4243: 1e9 } } }))
  }
} else if (DISK === 'first') stored.set('diskWatch', true)
// `<node> -v` as the pretend computer answers it (each try is printed, so the places looked in show).
const isNode = p => /(^|\/)node(\.exe)?$/i.test(p)
const nodeV = argv => {
  const p = argv[0], bare = p === 'node', nvm = /\/nvm\/v([\d.]+)\/node\.exe$/.exec(p)
  const v = (NODE === 'ok' || NODE === 'crash') && bare ? `v${THIS_NODE}` : NODE === 'old' && bare ? 'v16.20.2' : NODE === 'elsewhere' && nvm ? `v${nvm[1]}` : ''
  console.log(`node -v: ${p} → ${v || 'not found'}`)
  return v ? { exitCode: 0, stdout: `${v}\n`, stderr: '' } : { exitCode: -1, stdout: '', stderr: 'not found' }
}
const git = argv => {
  if (!GIT) return { exitCode: 128, stdout: '', stderr: 'fatal: not a git repository (or any of the parent directories): .git' }
  const a = argv.join(' ')
  // (Each read is printed, so Refresh now can be seen to reach git.)
  if (a.includes('status --porcelain=v2')) { console.log(`git status read #${++gitReads} at ${new Date().toLocaleTimeString()}${GIT_FAIL.has(gitReads) ? ' (made to fail)' : ''}`); if (GIT_FAIL.has(gitReads)) return { exitCode: -1, stdout: '', stderr: 'timed out' } }
  if (a.includes('status --porcelain=v2')) return { exitCode: 0, stdout: '# branch.oid abc123\n# branch.head feature/a-really-long-branch-name-for-the-adapter-retry-work\n# branch.upstream origin/feature/a-really-long-branch-name-for-the-adapter-retry-work\n# branch.ab +3 -1\n1 .M N... 100644 100644 100644 a b src/adapters/fixture.js\n1 M. N... 100644 100644 100644 a b src/adapters/index.js\n? notes/scratch.txt\n? src/adapters/a-file-with-a-very-long-name-that-should-wrap-or-clip-nicely.ts\n', stderr: '' }
  if (a.includes('rev-parse --path-format=absolute --git-dir')) return { exitCode: 0, stdout: `${P}/.git\n${P}/.git\n${P}\n`, stderr: '' }
  if (a.includes('rev-parse')) return { exitCode: 0, stdout: `${P}/.git\n`, stderr: '' }
  if (a.includes('remote get-url')) return { exitCode: 0, stdout: 'https://github.com/example/adapter-demo.git\n', stderr: '' }
  // (As git.ts asks: hash, commit time, author, subject, tab-separated.)
  if (a.includes('log')) { const t = Math.floor(now() / 1000); return { exitCode: 0, stdout: [['abc1234', t - 600, 'Pat Example', 'Fix the retry loop so it stops after three tries'], ['def5678', t - 7200, 'Pat Example', 'Load adapter fixtures from tests/fixtures instead of the network, for every provider including the beta ones'], ['0a1b2c3', t - 86400 * 3, 'Sam Sample', 'Docs: offline flag']].map(x => x.join('\t')).join('\n') + '\n', stderr: '' } }
  return { exitCode: 0, stdout: '', stderr: '' }
}
const children = []
const regs = []
const fire = (ev, e, bottom) => {
  const mine = regs.filter(r => r.ev === ev && Object.entries(r.m).every(([k, v]) => (v instanceof RegExp ? typeof e[k] === 'string' && v.test(e[k]) : e[k] === v)))
  const run = i => (i < mine.length ? mine[i].fn($, e, x => run(i + 1, x)) : bottom(e))
  return run(0)
}
const $ = {
  command: { register: async () => {} },
  ui: { open: async o => void console.log(`pane opened: ${o.title}`), resolve: () => elements, toast: async t => void console.log(`toast ${at()}: ${t}`), invalidate: () => {} },
  clock: { every: (ms, fn) => { const t = setInterval(fn, ms); return { cancel: () => clearInterval(t) } }, after: (ms, fn) => { const t = setTimeout(fn, ms); return { cancel: () => clearTimeout(t) } } },
  fs: {
    read: async p => (globalThis.__procRead?.(p) !== undefined ? globalThis.__procRead(p) : disk.has(p) ? disk.get(p) : Promise.reject(new Error(`ENOENT ${p}`))),
    exists: async p => disk.has(p) || [...disk.keys()].some(k => k.startsWith(`${p}/`)),
    // (A saved log is also copied to <tmp>/crew-qa/saved, so its text can be checked.)
    // (With ifVersion, as the engine's: only while the file stands at that version, 0 while absent.)
    write: async (p, t, o) => { if (o && 'ifVersion' in o && verOf(p) !== o.ifVersion) return { isSet: false, version: verOf(p) }; versions.set(p, verOf(p) + 1); disk.set(p, t); if (LIVE === 'real' && p.endsWith('/disk-live.lock')) { mkdirSync(dirname(REAL_LOCK), { recursive: true }); writeFileSync(REAL_LOCK, t) } mtimes.set(p, Date.now()); if (o) return { isSet: true, version: verOf(p) }; if (p.includes('/crew-logs/')) { mkdirSync(join(out, 'saved'), { recursive: true }); writeFileSync(join(out, 'saved', p.split('/').pop()), t) } },
    mkdir: async () => {},
    remove: async (p, o) => { if (o && 'ifVersion' in o && verOf(p) !== o.ifVersion) return { isDeleted: false, version: verOf(p) }; disk.delete(p); if (LIVE === 'real' && p.endsWith('/disk-live.lock')) rmSync(REAL_LOCK, { force: true }); return o ? { isDeleted: true, version: 0 } : undefined },
    stat: async p => (disk.has(p) ? { kind: 'file', size: disk.get(p).length, mtimeMs: mtimes.get(p) ?? 1, isLink: false, version: verOf(p) } : Promise.reject(new Error(`ENOENT ${p}`))),
    list: async p => {
      const names = new Map()
      for (const k of disk.keys()) if (k.startsWith(`${p}/`)) { const rest = k.slice(p.length + 1); const n = rest.split('/')[0]; names.set(n, rest.includes('/') ? 'directory' : 'file') }
      return [...names].map(([name, kind]) => ({ name, kind, mtimeMs: mtimes.get(`${p}/${name}`) ?? 1 + (disk.get(`${p}/${name}`)?.length ?? 0) }))
    },
  },
  model: { complete: async () => ({ isAnswered: true, text: '## Goal\nPretend summary.' }) },
  store: { get: async k => stored.get(k), set: async (k, v) => void stored.set(k, v) },
  session: {
    // (Compacting, as the engine does it: a 40 → 6 compaction through the mod's hook.)
    compact: async () => fire('session.compact', { trigger: 'plugin', messages: Array.from({ length: 40 }, () => ({})) }, async () => ({ messages: Array.from({ length: 6 }, () => ({})) })),
    cwd: async () => P, id: async () => 'qa-session',
    surfaces: async () => (SURFACE === 'none' ? Promise.reject(new Error('unknown method')) : [SURFACE]),
    usage: async a => ({ cost: { usd: spent }, context: { window: measuredWindow, tokens: ctxTokens, ...(a?.breakdown ? { breakdown: { autoCompactThreshold: Math.round(measuredWindow * 0.8), isAutoCompactEnabled: true } } : {}) }, rateLimits: [{ kind: 'five_hour', percentUsed: 37.5, resetsAt: new Date(now() + 2 * 3600_000).toISOString() }] }),
  },
  env: { get: async n => ({ USERPROFILE: HOME, CLAUDE_CODE_HOST_SESSION_ID: ME, OS: OS_KIND === 'win' ? 'Windows_NT' : undefined, APPDATA: `${HOME}\\AppData\\Roaming`, LOCALAPPDATA: `${HOME}\\AppData\\Local`, ProgramFiles: 'C:\\qa-programs' })[n] },
  state: { get: async () => ({ value: [], version: 0 }) },
  plugin: { root: MOD },
  tool: {
    check: async () => ({ decision: 'allow' }),
    // (Opening another chat beside this one: --open-ok says the app did; else it fails, as where there is no split view.)
    call: async e => e.tool === 'mcp__ccd_window__open_session_in' ? (console.log(`open_session_in ${e.session_id} ${e.target} → ${flag('--open-ok') ? 'opened' : 'error'}`), { isError: !flag('--open-ok'), text: flag('--open-ok') ? 'ok' : 'Error: no split view here' }) : (console.log(`chat list read ${at()} ${JSON.stringify({ linked: e.linked, limit: e.limit })}`), { result: {}, text: JSON.stringify((e.linked ? chatList.filter(function mine(r) { return r.startedBy === ME || chatList.some(p => p.sessionId === r.startedBy && mine(p)) }) : chatList).filter(r => r.sessionId !== ME)) }),
  },
  process: {
    // (Claude's own pid, as the engine's hook environment has it.)
    hookEnv: async () => ({ CLAUDE_PID: String(PID_ME) }),
    run: async argv => (OS_KIND !== 'win' && unixRun(argv)) || (argv[0] === 'powershell.exe' ? diskPs(argv) : isNode(argv[0]) && argv[1] === '-v' ? nodeV(argv) : argv[0] === 'git' ? git(argv) : argv[0] === 'gh' ? { exitCode: 1, stdout: '', stderr: 'gh: not found' } : { exitCode: 1, stdout: '', stderr: 'no such program here' }),
    spawn: ({ argv }) => {
      // Disk watch's live reader (Windows): pretend, reading the pretend drives every 2.5 s while its lock is there.
      if (argv[0] === 'powershell.exe' && LIVE === 'real') {
        const ch = spawn('powershell.exe', argv.slice(1).map(a => a.split(`${HOME}/.claude/crew-map/disk-live.lock`).join(REAL_LOCK.replace(/\\/g, '/'))), { stdio: ['ignore', 'pipe', 'ignore'] })
        console.log(`disk read ${at()}: real live reader started, pid ${ch.pid}`)
        ch.on('exit', c => console.log(`disk read ${at()}: real live reader (pid ${ch.pid}) ended, code ${c}`))
        children.push(ch)
        return (async function* () { for await (const d of ch.stdout) yield { stream: 'stdout', text: d.toString() } })()
      }
      if (argv[0] === 'powershell.exe') return liveReader()
      // The website runs on this Node, whichever path the mod found it at; with --node crash it dies at once.
      if (isNode(argv[0])) console.log(`website started with ${argv[0]}${NODE === 'crash' ? ' (made to crash)' : ''}`)
      const ch = isNode(argv[0]) ? spawn(process.execPath, NODE === 'crash' ? ['-e', "console.error('pretend crash'); process.exit(1)"] : argv.slice(1)) : spawn(argv[0], argv.slice(1))
      children.push(ch)
      return (async function* () { for await (const d of ch.stdout) yield { stream: 'stdout', text: d.toString() } })()
    },
  },
  http: { fetch: (url, o) => fetch(url, o) },
  // (A prompt a mod sends starts a turn: Crew's name reminder is answered as `then` says, see --cmd.)
  prompt: { submit: async p => { console.log(`prompt sent (a turn) ${at()}: ${p.text.slice(0, 90)}`); if (p.text === 'Please follow CLAUDE.md.') setTimeout(() => void remindTurn(p.text), 800) } },

}
let spent = 0
let ctxTokens = 120000
// --model <id> / --window <n>: the main Claude's model and the window the engine measures for it (see --cmd model, measure).
let mainModelId = arg('--model', 'claude-opus-5-5')
// --ttl 5m|1h: the prompt cache's lifetime in the engine's measure.
var CACHE_TTL = arg('--ttl', '5m')
let measuredWindow = Number(arg('--window', '200000'))
const stepModel = new Map()
register((ev, m, fn) => { regs.push({ ev, m: fn ? m : {}, fn: fn ?? m }); return { catch() {} } }, {})
const stop = () => { for (const ch of children) ch.kill(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

// ── Start, and find the website ───────────────────────────────────────────────────────────────────
const find = (x, pred, acc = []) => { if (!x || typeof x !== 'object') return acc; if (pred(x)) acc.push(x); for (const c of x.props?.children ?? []) find(c, pred, acc); return acc }
await fire('session.start', {}, async () => ({}))
const crew = async () => console.log(`/crew replied: ${(await fire('command.run', { command: 'crew', args: '' }, async () => ({})))?.text}`)
await crew()
// The pane as text: one line a row, a Link as [label](href), a coloured Text with its colour first.
const textOf = x => { if (x == null || x === false) return ''; if (typeof x !== 'object') return String(x); if (Array.isArray(x)) return x.map(textOf).join(''); const p = x.props || {}
  if (x.type === 'Link') return `[${p.label ?? textOf(p.children)}](${p.href})`; if (x.type === 'Button') return `[${p.label ?? textOf(p.children)}]`
  if (x.type === 'Text') return (p.color ? `{${p.color}}` : '') + textOf(p.children); return paneLines(x).join(' / ') }
const paneLines = x => { if (!x || typeof x !== 'object') return [textOf(x)]; const p = x.props || {}; const kids = (p.children ?? []).flat(Infinity)
  return x.type === 'Box' && p.flexDirection === 'column' ? kids.flatMap(k => (k?.type === 'Box' ? paneLines(k) : [textOf(k)])) : [kids.map(textOf).join('')] }
const showPane = async (surface, n = 6) => { const t = await fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface, props: { bodyColumns: 100 }, viewport: { columns: 100 } }, async () => ({})); console.log(`── pane (${surface}) ──\n${paneLines(t).filter(l => l.trim()).slice(0, n).join('\n')}\n──`) }
let url = ''
for (let i = 0; i < 200 && !url; i++) {
  await new Promise(r => setTimeout(r, 50))
  const t = await fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'desktop', props: { bodyColumns: 100 }, viewport: { columns: 100 } }, async () => ({}))
  url = find(t, x => x.type === 'Link' && /^http:\/\/127/.test(x.props?.href ?? ''))[0]?.props?.href ?? ''
}
if (!url && NODE === 'ok') { console.error('The website did not start.'); stop() }
const NO_SITE = !url
if (NO_SITE) { console.log('No website: the pane draws the crew.'); await showPane('desktop', 4) }
writeFileSync(join(out, 'url.txt'), url)
console.log(`Claude Crew ${version} (${MOD})${GIT ? '' : ', no git'}\n${url}`)

// ── The cast ──────────────────────────────────────────────────────────────────────────────────────
let n = 0
const wait = ms => new Promise(r => setTimeout(r, ms))
const call = (e, agentId, result = { text: 'ok' }) => fire('tool.call', { ...e, tool_use_id: `qa${n++}`, ...(agentId ? { agentId } : {}) }, async () => result)
const say = (text, agentId) => fire('session.append', { door: 'response', message: { role: 'assistant', content: [{ type: 'text', text }] }, origin: {}, uuid: `u${n++}`, ...(agentId ? { agentId } : {}) }, async () => ({}))
const step = (agentId, tokens) => (async () => { const g = fire('turn.step', { model: agentId ? stepModel.get(agentId) ?? 'claude-opus-5-5' : mainModelId, ...(agentId ? { agentId } : {}) }, async function* () { return { usage: { input_tokens: 2000, cache_read_input_tokens: tokens, output_tokens: 800 } } }); if (g?.[Symbol.asyncIterator]) { for (let r = await g.next(); !r.done; r = await g.next()); } else await g })().catch(() => {})
const spawnHelper = async (id, kind, description, prompt) => {
  await call({ tool: 'Agent', description, prompt, subagent_type: kind, run_in_background: true })
  await fire('agent.spawn', { tool_use_id: `sp-${id}`, prompt, description, subagentType: kind, provider: {}, parentModel: 'claude-opus-5-5' }, async () => ({ agentId: id }))
}
const LONG_TASK = 'Fix the adapter tests and make them run offline: every provider adapter should load its recorded fixtures from tests/fixtures instead of the network, the retry loop must stop after three tries with a clear error, and the docs page that lists the adapters needs the new offline flag explained with an example for each provider, including the two that are still in beta and the one that is deprecated but still shipped.'
await fire('turn.start', { text: LONG_TASK, turnId: 'T1' }, async () => ({ turnId: 'T1' }))
await fire('session.measure', { context: { window: 200000, tokens: 90000 } }, async () => ({}))
for (const f of ['src/adapters/index.js', 'src/adapters/types.ts', 'tests/adapter.test.ts', 'src/adapters/providers/a-very-long-provider-file-name-for-wrapping.ts']) await call({ tool: 'Read', file_path: `${P}/${f}` })
await say('The fixture has to return the same shape as the live adapter, or the old tests break, so I will mirror its types exactly and keep the retry policy in one place.')
await call({ tool: 'TodoWrite', todos: [
  { content: 'Read the adapters', status: 'completed', activeForm: 'Reading the adapters' },
  { content: 'Write the offline fixture loader', status: 'in_progress', activeForm: 'Writing the offline fixture loader' },
  { content: 'Stop the retry loop after three tries', status: 'pending', activeForm: 'Stopping the retry loop' },
  { content: 'Explain the offline flag in the docs, with one example per provider including the beta ones and the deprecated one', status: 'pending', activeForm: 'Explaining the offline flag' },
] })
await call({ tool: 'Edit', file_path: `${P}/src/adapters/fixture.js`, old_string: 'const live = true', new_string: 'const live = false\nconst dir = "tests/fixtures"\nexport const load = name => read(dir, name)' })
await step(undefined, 88000)
await spawnHelper('qa-scout', 'Explore', 'Find every adapter that calls the network', 'Find every adapter in src/adapters that calls the network directly, and list the file and line.')
await spawnHelper('qa-atlas', 'general-purpose', 'Run the adapter tests and report failures', 'Run npm test -- adapter and tell me which tests fail and why, quoting the first error of each.')
await spawnHelper('qa-longname', 'a-custom-agent-type-with-a-really-long-name', 'A helper whose task text is very long so it has to wrap across several lines in the card and in Details without clipping or overlapping anything around it', 'Check the long text.')
await call({ tool: 'Grep', pattern: 'fetch\\(', path: `${P}/src` }, 'qa-scout')
await call({ tool: 'Read', file_path: `${P}/src/adapters/http.js` }, 'qa-scout')
await step('qa-scout', 40000)
// A failing test run, with output.
await call({ tool: 'Bash', command: 'npm test -- adapter', description: 'Run the adapter tests' }, 'qa-atlas', { text: '> adapter-demo@1.0.0 test\n\n FAIL tests/adapter.test.ts\n  ✕ loads the fixture (12 ms)\n  ✕ retries three times (4 ms)\n  ✓ parses the reply\n\nTests: 2 failed, 22 passed, 24 total\nExit code: 1', isError: true })
await call({ tool: 'Bash', command: 'node scripts/a-command-that-does-not-exist.mjs --with --many --flags --to --make --it --long', description: '' }, 'qa-atlas', { text: 'Error: Cannot find module scripts/a-command-that-does-not-exist.mjs\nExit code: 1', isError: true })
await call({ tool: 'Write', file_path: `${P}/docs/offline.md`, content: '# Offline\n\nSet ADAPTER_OFFLINE=1.\n' })
// A file with a long name, alone in its folder (Touched cuts it with … and shows the whole path on hover).
await call({ tool: 'Edit', file_path: `${P}/src/adapters/providers/legacy/a-provider-adapter-with-a-really-long-file-name-for-the-beta-endpoints.ts`, old_string: 'v1', new_string: 'v2' })
await say('Atlas found two failing tests: the fixture loader and the retry count. I will fix the retry count first.')
// A needs-you: a permission asked of a helper that stays quiet (a call by the Claude itself would clear it), left open.
void fire('classic.PermissionRequest', { agent_id: 'qa-longname', tool_name: 'Bash', tool_input: { command: 'rm -rf build && npm run build -- --clean --everything' } }, () => new Promise(() => {}))
// A test run left running (its timer counts up).
void fire('tool.call', { tool: 'Bash', command: 'npm test -- --watch=false', description: 'Run all the tests', tool_use_id: `qa${n++}`, agentId: 'qa-atlas' }, () => new Promise(() => {}))
// A pretend secret in a command and in a thought.
await call({ tool: 'Bash', command: `curl -H "Authorization: Bearer ${FAKE_KEY}" https://api.example.test/v1/models`, description: 'Check the API key works' }, undefined, { text: '{"data":[]}\nExit code: 0' })
await say(`The CI config sets GITHUB_TOKEN=${FAKE_GH} in plain text; that should move to a secret.`)
// One compaction of the main chat (40 messages in, 6 out).
await fire('session.compact', { trigger: 'auto', messages: Array.from({ length: 40 }, () => ({})) }, async () => ({ messages: Array.from({ length: 6 }, () => ({})) })).catch(e => console.error('compact:', e.message))
// The engine's measure: context, usage limits, and (newer engines) the main thread's prompt cache.
const castAt = now()
const measure = () => fire('session.measure', {
  context: { window: measuredWindow, tokens: ctxTokens },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 37.5, resetsAt: new Date(castAt + 2 * 3600_000 + 17 * 60_000).toISOString() },
    { kind: 'seven_day', percentUsed: 91.2, resetsAt: new Date(castAt + 3 * 86400_000).toISOString() },
  ],
  ...(OLD_ENGINE ? {} : { promptCache: now() < castAt + CACHE_FOR ? { isWarm: true, expiresAt: castAt + CACHE_FOR, ttl: CACHE_TTL } : { isWarm: false, ttl: CACHE_TTL } }),
}, async () => ({})).catch(e => console.error('measure:', e.message))
await measure()
setInterval(measure, 5000)
if (IDLE) {
  // Helpers finish with a reply, then the main Claude's turn ends with its answer.
  const usage = { input_tokens: 3000, cache_read_input_tokens: 60000, cache_creation_input_tokens: 4000, output_tokens: 1200 }
  for (const [id, answer] of [['qa-scout', 'Three adapters call fetch directly: http.js:12, beta-one.ts:40 and legacy.js:7.'], ['qa-atlas', 'Two tests fail: the fixture loader (missing dir) and the retry count (it tries five times).']])
    await fire('turn.complete', { agentId: id, reason: 'answer', answer, usage }, async () => ({})).catch(e => console.error('complete:', e.message))
  await fire('turn.complete', { reason: 'answer', answer: 'The fixtures load offline now and the retry loop stops after three tries. The docs still need the offline flag explained; one helper is waiting on you to allow a clean build.', usage }, async () => ({})).catch(e => console.error('complete:', e.message))
}
spent = 3.18
console.log(`Cast ready. ${at()}`)
// Without a website: the pane with the whole crew drawn, the same in a terminal, then /crew once more
// (a crash is tried again; no Node still says how to fix it). Then it ends.
if (NO_SITE) { await showPane('desktop', 40); await showPane('terminal', 6); await crew(); await showPane('desktop', 3); stop() }
if (NEW_CHAT >= 0) setTimeout(async () => {
  const id = 'local_qa-newchat'
  const cwd = WORKTREE ? `${P}/.claude/worktrees/qa-new-chat` : P
  console.log(`start_session ${at()}: the app lists it in ${NEW_CHAT} s`)
  setTimeout(() => { chatList.push(chatRow(id, { name: 'new-chat', title: 'Add a fixture for the beta provider', startedBy: ME, isRunning: true, lastActivityAt: iso(0), cwd: cwd.replace(/\//g, '\\'), ...(WORKTREE ? { branch: 'claude/qa-new-chat' } : {}) })); console.log(`new chat listed ${at()}`) }, NEW_CHAT * 1000)
  await call({ tool: 'mcp__ccd_session__start_session', title: 'Add a fixture for the beta provider', prompt: 'Add a fixture for the beta provider.', initiation: 'user_asked', ...(WORKTREE ? { use_worktree: true } : {}) }, undefined, { text: JSON.stringify({ started: true, sessionId: id }) })
}, 15000)

// ── --cmd: turns played from <tmp>/crew-qa/cmd.txt, one command a line ─────────────────────────────
//   say <reply>       the person writes; Claude's turn ends with <reply> (say - : tools only)
//   then <reply>      how Claude answers Crew's reminders from now on (default: "Done." without the name; - : tools only)
//   notice <reply>    a background task reports in; Claude's turn ends with <reply>
//   ctx <tokens>      the main Claude's context from the next turn (window 200000)
//   nestflag <missed|reminded|compacted|none>   the nested chat docs-build's card flag
//   md                print CLAUDE.md;  nomd: delete it
let remindAnswer = 'Done.'
let reminders = 0
const turnUsage = () => ({ input_tokens: 2000, cache_read_input_tokens: ctxTokens, output_tokens: 300 })
const endTurn = async (answer, text) => {
  await fire('turn.start', { text, turnId: `T${n++}` }, async () => ({}))
  await step(undefined, ctxTokens)
  if (answer) await say(answer)
  await fire('turn.complete', { reason: 'answer', answer, usage: turnUsage() }, async () => ({})).catch(e => console.error('complete:', e.message))
}
async function remindTurn(text) {
  console.log(`reminder #${++reminders} answered ${at()}: ${remindAnswer || '(tools only)'}`)
  await fire('prompt.submit', { text, origin: { kind: 'plugin' } }, async () => ({}))
  if (!remindAnswer) await call({ tool: 'Read', file_path: `${P}/CLAUDE.md` })
  await endTurn(remindAnswer, text)
}
const cmds = {
  say: async a => { await fire('prompt.submit', { text: 'Carry on, please.', origin: { kind: 'user' } }, async () => ({})); if (a === '-') await call({ tool: 'Read', file_path: `${P}/README.md` }); await endTurn(a === '-' ? '' : a, 'Carry on, please.') },
  then: async a => void (remindAnswer = a === '-' ? '' : a),
  notice: async a => endTurn(a, '<task-notification><task-id>bg1</task-id><status>completed</status><summary>Background command "npm run build" completed</summary></task-notification>'),
  ctx: async a => void (ctxTokens = Number(a) || ctxTokens),
  // model <id> [window]: /model, the main Claude's next steps use it; with a window, the engine's next measure (every 5 s) reports it.
  model: async a => { const [id, win] = a.trim().split(' '); mainModelId = id; if (Number(win)) measuredWindow = Number(win); console.log(`main model now ${mainModelId}${Number(win) ? ` (the engine measures ${win} from its next measure)` : ''}`) },
  // measure <window>: the engine measures the main window (and so where auto-compaction runs).
  measure: async a => { measuredWindow = Number(a) || measuredWindow; await measure() },
  // step <agent> <model> <tokens>: one model request of a helper (qa-scout, qa-atlas, qa-longname) or main.
  step: async a => { const [who, model, tok] = a.split(' '); if (who !== 'main') stepModel.set(who, model); else mainModelId = model; await step(who === 'main' ? undefined : who, Number(tok) || 50000) },
  // nest <chat id> <row> <label> <ctx %> <window>: a pretend chat file's card row (model, context); e.g. local_qa-docs main "Opus 5.6" 12 1000000.
  nest: async a => { const [chat, row, label, pct, win] = a.match(/"[^"]*"|\S+/g).map(x => x.replace(/^"|"$/g, '')); const k = `${HOME}/.claude/crew-map/chats/${chat}.json`; const j = JSON.parse(disk.get(k)); if (!j.card.rows.some(x => x.id === row)) return console.log(`nest: no row ${row} in ${chat}`); if (!nestEdits.has(chat)) nestEdits.set(chat, new Map()); nestEdits.get(chat).set(row, { label, pct: Number(pct), win: Number(win) }); applyNest(chat, j.card.rows); j.at = now(); disk.set(k, JSON.stringify(j)); mtimes.set(k, now()); console.log(`${chat} ${row}: ${label} ${pct}% of ${win}`) },
  // pull E: / plug E: / asleep E: — a drive pulled out (it leaves the list), plugged back (counters from 0), spun down (health not asked).
  pull: async a => { const i = qaDrives.findIndex(d => d.letters.includes(a.trim().toUpperCase())); if (i < 0) return console.log(`pull: no ${a}`); pulled.push(...qaDrives.splice(i, 1)); console.log(`${a} pulled out`) },
  plug: async a => { const i = pulled.findIndex(d => d.letters.includes(a.trim().toUpperCase())); if (i < 0) return console.log(`plug: ${a} is not pulled`); const d = pulled.splice(i, 1)[0]; qaDrives.push({ ...d, r: 0, w: 0 }); console.log(`${a} plugged back in`) },
  asleep: async a => { const d = qaDrives.find(x => x.letters.includes(a.trim().toUpperCase())); if (d) d.asleep = !d.asleep; console.log(`${a} ${d?.asleep ? 'spun down' : 'awake'}`) },
  nestflag: async a => { const k = `${HOME}/.claude/crew-map/chats/local_qa-docs.json`; const j = JSON.parse(disk.get(k)); j.card.rows[0].flag = a === 'none' ? undefined : a; j.at = now(); disk.set(k, JSON.stringify(j)); mtimes.set(k, now()) },
  md: async () => console.log(disk.has(`${P}/CLAUDE.md`) ? `── CLAUDE.md ──\n${disk.get(`${P}/CLAUDE.md`)}──` : 'CLAUDE.md: none'),
  nomd: async () => void disk.delete(`${P}/CLAUDE.md`),
}
if (flag('--cmd')) {
  const cmdFile = join(out, 'cmd.txt')
  writeFileSync(cmdFile, '')
  let busyCmd = false
  setInterval(async () => {
    if (busyCmd) return
    const t = readFileSync(cmdFile, 'utf8')
    if (!t.trim()) return
    busyCmd = true
    writeFileSync(cmdFile, '')
    for (const line of t.split(/\r?\n/).filter(l => l.trim())) {
      const [c, ...rest] = line.trim().split(' ')
      console.log(`> ${line.trim()} ${at()}`)
      await (cmds[c] ?? (async () => console.log('unknown command')))(rest.join(' ')).catch(e => console.error(c, e.message))
    }
    busyCmd = false
  }, 500)
  console.log(`Commands: ${cmdFile}`)
}

// ── Keep it busy ──────────────────────────────────────────────────────────────────────────────────
if (!QUIET) {
  const files = ['src/adapters/index.js', 'src/adapters/fixture.js', 'src/adapters/retry.js', 'tests/adapter.test.ts', 'docs/offline.md', 'src/adapters/providers/beta-one.ts']
  let k = 0
  setInterval(() => {
    k++
    const f = files[k % files.length]
    const who = ['qa-scout', undefined, 'qa-atlas'][k % 3]
    if (k % 10 === 0) void call({ tool: 'Bash', command: 'npm test -- adapter', description: 'Run the adapter tests' }, who, k % 20 ? { text: 'Tests: 24 passed, 24 total\nExit code: 0' } : { text: 'Tests: 1 failed, 23 passed\nExit code: 1', isError: true })
    else if (k % 4 === 0) void call({ tool: 'Edit', file_path: `${P}/${f}`, old_string: `v${k - 1}`, new_string: `v${k}\n// line ${k}` }, who)
    else if (k % 7 === 0) void say(`Step ${k}: the change in ${f} keeps the shape the old tests expect.`, who)
    else void call({ tool: 'Read', file_path: `${P}/${f}` }, who)
    ctxTokens = Math.min(190000, ctxTokens + 1500)
    spent = +(spent + 0.01).toFixed(2)
  }, 2000)
}
