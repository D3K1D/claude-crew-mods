// 1.15.0: other projects' chats at work (a fold at the bottom of the crew), the instructions check (a marked
// line in the project's CLAUDE.md, a flag and a reminder when a reply misses the name), the CLAUDE.md viewer,
// and Disk watch (one shared sampler, its speeds, writers, health). Pretend data only.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'

globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const el = name => props => ({ type: name, props })
const elements = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Link: el('Link'), Select: el('Select'), Input: el('Input') }
const here = fileURLToPath(new URL('.', import.meta.url))
// The pure parts on their own: the CLAUDE.md line, the name match, a disk sample.
const unit = join(here, '..', '.build', 'v115-unit.mjs')
await build({ stdin: { contents: "export * from './names'\nexport * from './disk'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' }, outfile: unit, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning' })
const U = await import(`file://${unit.replace(/\\/g, '/')}`)
const { register } = await import('../.build/crew-map.mjs')

let fails = 0
const check = (label, cond, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`)
}

// ── The CLAUDE.md line and the name ──
const MARK = '<!-- added by Claude Crew: name check -->'
check('no CLAUDE.md: the file is just Crew\'s line', U.withNameLine(undefined, 'Sam') === `Say "Sam" in every reply to me. ${MARK}\n`, JSON.stringify(U.withNameLine(undefined, 'Sam')))
const md = '# Project\r\n\r\n- Two spaces.\r\n'
const on = U.withNameLine(md, 'Sam')
check('a CLAUDE.md: the line goes at the end, its CRLF line endings kept, nothing else changed', on === `${md}Say "Sam" in every reply to me. ${MARK}\r\n`, JSON.stringify(on))
check('a new name: the line changes (still one)', U.withNameLine(on, 'Robin') === `${md}Say "Robin" in every reply to me. ${MARK}\r\n`)
check('off: only the marked line comes out', U.withoutNameLine(U.withNameLine(on, 'Robin')) === md)
check('a file without no final newline gets one before the line', U.withNameLine('# A', 'Sam') === `# A\nSay "Sam" in every reply to me. ${MARK}\n`)
check('a line that only looks like it (no mark) stays', U.withoutNameLine('Say "Sam" in every reply to me.\n') === 'Say "Sam" in every reply to me.\n')
check('the name match: any case, a whole word', U.saysName('Done, sam.', 'Sam') && U.saysName('SAM: all set', 'Sam') && !U.saysName('Samuel fixed it', 'Sam') && !U.saysName('Done.', 'Sam'))
check('...a name with a space or an accent', U.saysName('Thanks, Ana María!', 'ana maría') && U.saysName('Danke, Jürgen.', 'Jürgen'))
check('a name is cleaned: one line, no quotes or marks, 40 characters at most', U.cleanName(' "Sam" <x>\n') === 'Sam x' && U.cleanName('x'.repeat(60)).length === 40)
check('the reminder, plain and short', U.REMINDER === 'Please follow CLAUDE.md.')

// ── Disk watch: one sample from two readings ──
const MB = 1024 * 1024
const s = U.sampleOf({ at: 0, drives: { dk: { r: 0, w: 0 } }, procs: { 7: 100 * MB, 8: 0 } }, { drives: [{ key: 'dk', name: 'C:', letters: ['C:'], r: 300 * 120 * MB, w: 300 * 150 * MB }], procs: [{ pid: 7, proc: 'node.exe', w: 100 * MB + 300 * 140 * MB, cmd: 'node build.mjs' }, { pid: 8, proc: 'git.exe', w: 0, cmd: 'git status' }, { pid: 9, proc: 'new.exe', w: 5 * MB, cmd: 'new' }] }, 300_000)
check('a sample: each drive\'s average read and write speed since the last (MB/s)', s.drives.dk.r === 120 && s.drives.dk.w === 150, JSON.stringify(s))
check('...its writers: by bytes written since the last, none for one not seen before or that wrote nothing', s.writers.length === 1 && s.writers[0].pid === 7 && s.writers[0].mbs === 140, JSON.stringify(s.writers))
check('heavy writing is 100 MB/s or more, averaged over a sample', U.HEAVY_MBS === 100)
const tree = [{ pid: 1, ppid: 0, n: 'claude' }, { pid: 2, ppid: 1, n: 'bash' }, { pid: 3, ppid: 2, n: 'node' }, { pid: 4, ppid: 0, n: 'other' }, { pid: 5, ppid: 4, n: 'npm' }, { pid: 6, ppid: 3, n: 'claude' }]
check('writers are only what Claude started: its descendants, not Claude itself or anything else', JSON.stringify(U.descendants(tree, x => x.n === 'claude').map(x => x.pid)) === '[2,3]')

// ── The mod, with its website ──
const HOME = 'C:/home'
const files = new Map()
const mt = new Map()
const ver = new Map()
const put = (p, t, at = Date.now()) => (files.set(p, t), mt.set(p, at), ver.set(p, (ver.get(p) ?? 0) + 1))
const verOf = p => (files.has(p) ? ver.get(p) : 0)
const stored = new Map()
const hooks = []
const children = []
const prompts = []
const later = []
const toolCalls = []
const compacts = []
const runs = []
const toasts = []
const intervals = []
const $ = {
  command: { register: async () => {} },
  ui: { open: async () => {}, resolve: () => elements, toast: async t => void toasts.push(t), invalidate: () => {} },
  // (Timers run, faster: the reads of other chats' files, the website's pushes.)
  clock: { every: (ms, fn) => { const t = setInterval(fn, Math.min(ms, 400)); intervals.push(t); return { cancel: () => clearInterval(t) } }, after: (ms, fn) => (ms <= 500 ? setTimeout(fn, ms) : later.push(fn), { cancel() {} }) },
  fs: {
    read: async p => (files.has(p) ? files.get(p) : Promise.reject(new Error(`ENOENT ${p}`))),
    exists: async p => files.has(p),
    write: async (p, t, o) => {
      if (!o || !('ifVersion' in o)) return void put(p, t)
      if (verOf(p) !== o.ifVersion) return { isSet: false, version: verOf(p) }
      put(p, t)
      return { isSet: true, version: verOf(p) }
    },
    stat: async p => (files.has(p) ? { kind: 'file', size: files.get(p).length, mtimeMs: mt.get(p), isLink: false, version: verOf(p) } : Promise.reject(new Error(`ENOENT ${p}`))),
    remove: async (p, o) => {
      if (o && 'ifVersion' in o && verOf(p) !== o.ifVersion) return { isDeleted: false, version: verOf(p) }
      files.delete(p)
      return o ? { isDeleted: true, version: 0 } : undefined
    },
    mkdir: async () => {},
    list: async p => [...files.keys()].filter(k => k.startsWith(`${p}/`) && !k.slice(p.length + 1).includes('/')).map(k => ({ name: k.slice(p.length + 1), kind: 'file', mtimeMs: mt.get(k) ?? 1 })),
  },
  model: { complete: async () => ({ isAnswered: true, text: '## Goal\nPretend.' }) },
  store: { get: async k => stored.get(k), set: async (k, v) => void stored.set(k, v) },
  session: {
    surfaces: async () => ['desktop'], cwd: async () => 'C:/proj', id: async () => 'chat-115',
    usage: async () => ({ context: { window: 200000 }, rateLimits: [] }),
    compact: async () => (compacts.push(Date.now()), { messages: [] }),
  },
  env: { get: async n => ({ USERPROFILE: HOME, CLAUDE_CODE_HOST_SESSION_ID: 'local_me', OS: 'Windows_NT' })[n] },
  state: { get: async () => ({ value: [], version: 0 }) },
  plugin: { root: join(here, '..', '..', 'crew-map') },
  tool: { check: async () => ({ decision: 'allow' }), call: async e => (toolCalls.push(e), { text: '[]' }) },
  process: {
    run: async argv => {
      runs.push(argv[0])
      if (argv[0] === 'node' && argv[1] === '-v') return { exitCode: 0, stdout: process.version + '\n', stderr: '' }
      if (argv[0] === 'git' && argv.join(' ').includes('--git-common-dir')) return { exitCode: 0, stdout: 'C:/proj/.git\n', stderr: '' }
      if (argv[0] === 'powershell.exe') {
        const sc = argv[argv.length - 1]
        const perf = () => [['0 C:', 1e9 + runs.length * 1e6, 2e9 + runs.length * 3e6, 0, 0]]
        if (sc.includes('Win32_PerfRawData')) return { exitCode: 0, stdout: JSON.stringify({ a: sc.includes('Start-Sleep') ? perf().map(r => [r[0], r[1] - 1e6, r[2] - 3e6, 0, 0]) : null, d: perf(), dd: [[0, 'QA-PRETEND', 'PCI\\QA', 'Pretend NVMe', 1e12, 'SCSI', 'Fixed hard disk media']], sys: 'C:', procs: [[42, 'node.exe', 5e8, 'node build.mjs']] }), stderr: '' }
        if (sc.includes('Get-PhysicalDisk')) return { exitCode: 0, stdout: JSON.stringify({ dh: true, disks: [{ i: 0, s: 'QA-PRETEND', p: 'PCI\\QA', m: 'Pretend NVMe', z: 1e12, st: 'Healthy', mt: 'SSD', bt: 'NVMe', n: [0, 310, 100, 4, 2e7, 900] }] }), stderr: '' }
      }
      return { exitCode: 1, stdout: '', stderr: 'no such program here' }
    },
    spawn: ({ argv }) => {
      const ch = spawn(argv[0], argv.slice(1))
      children.push(ch)
      return (async function* () {
        for await (const d of ch.stdout) yield { stream: 'stdout', text: d.toString() }
      })()
    },
  },
  http: { fetch: (url, o) => fetch(url, o) },
  prompt: { submit: async p => void prompts.push(p.text) },
}
register((ev, m, fn) => (hooks.push({ ev, m: fn ? m : {}, fn: fn ?? m }), { catch() {} }), {})
const fire = (ev, e, bottom = async () => ({})) => {
  const mine = hooks.filter(r => r.ev === ev && Object.entries(r.m).every(([k, v]) => e[k] === v))
  const run = i => (i < mine.length ? mine[i].fn($, e, x => run(i + 1, x)) : bottom(e))
  return run(0)
}
const wait = ms => new Promise(r => setTimeout(r, ms))
const crew = () => globalThis.__store.get('crew')
const runLater = async () => {
  for (let i = 0; i < 5 && later.length; i++) {
    for (const fn of later.splice(0)) fn()
    await wait(60)
  }
}
const reminders = () => prompts.filter(t => t === 'Please follow CLAUDE.md.').length
const done = () => {
  for (const t of intervals) clearInterval(t)
  for (const ch of children) ch.kill()
  console.log(`${fails} failing check(s)`)
  process.exit(fails ? 1 : 0)
}

// Other projects' chats, as their files say (rewritten a moment ago: live), and some that must not show.
const nrow = (id, name, o = {}) => ({ id, name, hue: 'h1', state: 'work', kind: 'edit', status: 'Editing', object: 'a.ts', time: '', total: 0, done: 0, progress: '', model: '', depth: 0, ...o })
const chat = (id, root, title, rows, o = {}, at = Date.now()) => put(`${HOME}/.claude/crew-map/chats/${id}.json`, JSON.stringify({ id, journal: `${id}-j`, total: 0, done: 0, doing: '', cwd: root, root, title, card: { cost: 0, tokens: 0, rows }, ...o, at }), at)
chat('local_b1', 'C:/work/billing', 'Move invoices', [nrow('main', 'Claude', { state: 'wait', kind: 'wait', status: 'Waiting' }), nrow('lint', 'Lint', { state: 'you', kind: 'you', status: 'Needs you', depth: 1, ask: 'Allow npm run lint?' }), nrow('old', 'Scout', { state: 'done', kind: 'done', status: '✓ Done', depth: 1 })], { kids: [{ id: 'local_b2', parent: 'local_b1' }] })
chat('local_b2', 'C:/work/billing', 'migrate-invoices', [nrow('main', 'Claude')])
chat('local_d1', 'C:/work/docs', 'Rebuild the index', [nrow('main', 'Claude', { status: 'Running', kind: 'shell' }), nrow('h', 'Docs', { depth: 1, kind: 'read', status: 'Reading' })])
chat('local_i1', 'C:/work/idle', 'Tidy', [nrow('main', 'Claude', { state: 'idle', kind: 'idle', status: 'Idle' })])
chat('local_s1', 'C:/work/stale', 'Gone quiet', [nrow('main', 'Claude')], {}, Date.now() - 10 * 60_000)
chat('local_p1', 'C:/proj', 'Same project', [nrow('main', 'Claude')])

try {
  await fire('session.start', {})
  await fire('command.run', { command: 'crew', args: '' })
  let url = ''
  for (let i = 0; i < 100 && !url; i++) {
    await wait(50)
    const t = JSON.stringify(await fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'desktop', props: { bodyColumns: 100 }, viewport: { columns: 100 } }))
    url = t.match(/http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{24}\//)?.[0] ?? ''
  }
  check('the website starts', !!url, JSON.stringify(await fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'desktop', props: { bodyColumns: 100 }, viewport: { columns: 100 } })).slice(0, 400) + ' runs:' + runs.join())
  const ac = new AbortController()
  const stream = await fetch(`${url}events`, { signal: ac.signal })
  const reader = stream.body.getReader()
  let got = ''
  void (async () => {
    for (let r = await reader.read(); !r.done; r = await reader.read()) got += new TextDecoder().decode(r.value)
  })().catch(() => {})
  let V = null
  const viewWith = async ok => {
    const until = Date.now() + 8000
    while (Date.now() < until) {
      // The newest view sent (an export or a reply is not one).
      const chunks = got.split('\n\n').filter(ch => !/^event: (export|reply)/.test(ch))
      for (let i = chunks.length - 1; i >= 0; i--) {
        const data = chunks[i].split('\n').find(l => l.startsWith('data: '))
        if (!data) continue
        try {
          V = JSON.parse(data.slice(6))
        } catch { continue }
        break
      }
      if (V && ok(V)) return V
      await wait(100)
    }
    return V
  }
  const press = id => fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id }) })
  const set = x => fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ set: x }) })

  // ── A. Other projects ──
  await viewWith(v => v.others?.length)
  const O = V?.others ?? []
  check('other projects: only those with a live chat at work, waiting or needing you (not idle, quiet for minutes, or this project)', JSON.stringify(O.map(p => p.name)) === '["billing","docs"]', JSON.stringify(O.map(p => p.name)))
  const bill = O[0]
  check('the one that needs you first; its chats: the waiting one, its helper that needs you, the chat it started under it; no done helper', JSON.stringify(bill?.rows.map(r => [r.id, r.depth, r.state])) === '[["op-local_b1",1,"wait"],["op-local_b1~lint",2,"you"],["op-local_b2",2,"work"]]', JSON.stringify(bill?.rows.map(r => [r.id, r.depth, r.state])))
  check('...counted: 1 needs you, 1 working; a chat card has its bubble, and its title for a name', bill?.you === 1 && bill?.work === 1 && bill.rows[0].chat && bill.rows[0].name === 'Move invoices' && !bill.rows[1].chat)
  check('...its helper needing you says to answer in that chat', /answer in that chat/.test(bill?.rows[1].where ?? ''), bill?.rows[1].where)
  check('each project its own colour, from a set apart from the Claudes\' (p0…p3)', O.every(p => /^p[0-3]$/.test(p.pc)) && O[0].pc !== O[1].pc, O.map(p => p.pc).join())
  check('none of them in this crew\'s rows (nor its counts)', ![...V.rows, ...V.project].some(r => /^op-/.test(r.id)) && (V.head.counts?.work ?? 0) < 3, JSON.stringify(V.head.counts))
  await press(bill.rows[0].details)
  await viewWith(v => v.tab === 'claude')
  check('Details of another project\'s chat: from its file (a chat in billing)', V.tab === 'claude' && JSON.stringify(V.lines).includes('a chat in billing'), JSON.stringify(V.lines).slice(0, 300))
  await press(bill.open)
  const opened = () => toolCalls.find(c => c.tool === 'mcp__ccd_window__open_session_in')
  for (let i = 0; i < 40 && !opened(); i++) await wait(50)
  check('"Open this project": its first chat beside this one in the desktop app', opened()?.session_id === 'local_b1' && opened()?.target === 'split', JSON.stringify(opened()))

  // ── B. Settings, the CLAUDE.md line, the viewer ──
  const tabAct = label => V.tabs.find(t => t.label === label)?.act
  await press(tabAct('Settings'))
  await viewWith(v => v.tab === 'settings' && v.settings)
  check('Settings: the check is off, no name; Disk watch off', V.settings.nameOn === false && V.settings.myName === '' && V.settings.diskOn === false)
  await press(V.settings.viewMd)
  await viewWith(v => v.tab === 'claudemd')
  check('View CLAUDE.md: the viewer tab (closable), and none in this project', V.md?.missing === true && V.md.path === 'C:/proj/CLAUDE.md' && V.tabs.some(t => t.t === 'CLAUDE.md ✕' && t.on), JSON.stringify(V.md))
  await press(V.tabs.find(t => t.t === 'CLAUDE.md ✕').act)
  await viewWith(v => v.tab === 'settings' && v.settings)
  await press(V.settings.nameActs[1])
  await viewWith(v => v.settings?.nameOn)
  check('on, with no name yet: nothing written', V.settings.nameOn && !files.has('C:/proj/CLAUDE.md'))
  await set({ myName: 'Sam' })
  await viewWith(v => v.settings?.myName === 'Sam' && v.settings.nameLine)
  check('a name: CLAUDE.md made with just Crew\'s line; Settings says so', files.get('C:/proj/CLAUDE.md') === `Say "Sam" in every reply to me. ${MARK}\n` && V.settings.nameLine, JSON.stringify(files.get('C:/proj/CLAUDE.md')))
  put('C:/proj/CLAUDE.md', `# Proj\n\nKeep it short.\n${files.get('C:/proj/CLAUDE.md')}`)
  await set({ myName: 'Robin' })
  await viewWith(v => v.settings?.myName === 'Robin')
  check('a new name: only the line changes', files.get('C:/proj/CLAUDE.md') === `# Proj\n\nKeep it short.\nSay "Robin" in every reply to me. ${MARK}\n`, JSON.stringify(files.get('C:/proj/CLAUDE.md')))
  await press(V.settings.viewMd)
  await viewWith(v => v.tab === 'claudemd' && v.md?.lines)
  check('the viewer: each line, the heading marked, Crew\'s line marked', V.md.lines.length === 4 && V.md.lines[0].head && V.md.lines[3].crew && !V.md.lines[2].crew, JSON.stringify(V.md.lines))
  const writes = () => [...mt.entries()].filter(([k]) => k === 'C:/proj/CLAUDE.md')[0]?.[1]
  const w0 = writes()

  // The check, played as turns: the person's, Crew's reminder's (answered as `then` says), a background task's notice.
  const end = (answer, o = {}) => fire('turn.complete', { reason: 'answer', answer, ...o })
  let turnNo = 0
  const turn = async (text, kind, answer) => {
    await fire('prompt.submit', { text, origin: { kind } })
    await fire('turn.start', { text, turnId: `T${++turnNo}` })
    await end(answer)
    await wait(100)
    await runLater()
  }
  const say = answer => turn('Carry on, please.', 'composer', answer)
  const remindTurn = answer => turn(U.REMINDER, 'plugin', answer)
  const notice = answer => turn('<task-notification><task-id>bg1</task-id><status>completed</status><summary>Background command "npm run build" completed</summary></task-notification>', 'task-notification', answer)
  const misses = () => crew().log.filter(l => l.text === '⚑ Instructions may be stale').length
  await fire('prompt.submit', { text: 'Fix it', origin: { kind: 'composer' } })
  await fire('turn.start', { text: 'Fix it', turnId: 'T0' })
  await end('All done: the tests pass.')
  await wait(150)
  check('a reply to the person without the name: flagged, and logged', crew().nameFlag?.misses === 1 && misses() === 1, JSON.stringify(crew().nameFlag))
  await press(tabAct('Activity') ?? V.tabs[0].act)
  const flagged = await viewWith(v => v.rows?.find(r => r.id === 'main')?.flag)
  check('...the main card shows the flag', flagged?.rows.find(r => r.id === 'main')?.flag === 'missed')
  await runLater()
  check('...once idle, one reminder; the flag says so', reminders() === 1 && crew().nameFlag?.did === 'reminded' && crew().log.some(l => l.text === '↻ Reminded'), JSON.stringify(prompts))
  // QA's F1: Claude answers each reminder with tools only, and background tasks report in with words.
  await remindTurn('')
  check('the turn the reminder caused, tools only: left alone (no miss, nothing sent)', crew().nameFlag?.misses === 1 && reminders() === 1, JSON.stringify({ f: crew().nameFlag, prompts }))
  for (const n of [1, 2, 3]) await notice(`Build ${n} finished.`)
  check('background tasks reporting in are no replies to the person: not checked, nothing sent', misses() === 1 && reminders() === 1 && !compacts.length, `${misses()} ${reminders()} ${compacts.length}`)
  await say('Fixed. Anything else, robin?')
  check('a reply with the name (any case): the flag clears', !crew().nameFlag)
  // A miss, its reminder answered with a miss: compacted, then reminded (2 actions); then only the flag.
  await say('Tests pass now.')
  check('the person\'s next reply misses: reminded', reminders() === 2, String(reminders()))
  await remindTurn('')
  await notice('Build 4 finished.')
  await remindTurn('Done again.')
  check('...the reply the reminder caused misses too: compacted, then reminded', compacts.length === 1 && reminders() === 3 && crew().nameFlag?.did === 'compacted' && crew().log.some(l => l.text === '⋯ Compacted'), `${compacts.length} ${reminders()} ${JSON.stringify(crew().nameFlag)}` + JSON.stringify(crew().log.slice(-5).map(l => l.text)))
  for (const answer of ['', 'Still missing it.', '', 'And again.']) await remindTurn(answer)
  for (const n of [5, 6, 7]) await notice(`Build ${n} finished.`)
  check('never a loop: 2 actions since the person wrote, whatever Crew\'s reminders or notices brought; then only the flag', reminders() === 3 && compacts.length === 1 && crew().nameFlag?.pending === undefined, `${reminders()} ${compacts.length} ${JSON.stringify(crew().nameFlag)}`)
  await say('Done.')
  check('the person writing starts the count over: a miss then acts again', reminders() === 4 || compacts.length === 2, `${reminders()} ${compacts.length}`)
  check('nothing wrote CLAUDE.md but Settings', writes() === w0)
  // Off: the line comes out (only it), the flag goes.
  await press(tabAct('Settings'))
  await viewWith(v => v.tab === 'settings' && v.settings?.nameOn)
  await press(V.settings.nameActs[0])
  await viewWith(v => v.settings && !v.settings.nameOn)
  check('off: only Crew\'s line removed; the flag cleared', files.get('C:/proj/CLAUDE.md') === '# Proj\n\nKeep it short.\n' && !crew().nameFlag, JSON.stringify(files.get('C:/proj/CLAUDE.md')))

  // ── C. Disk watch ──
  // (The system drive's part of the payload: each drive its own.)
  const sys = v => v.disk.drives.find(d => d.system) ?? v.disk.drives[0]
  check('Disk watch off: no sample was taken (nothing ran)', !runs.includes('powershell.exe'))
  await press(V.settings.diskActs[1])
  await viewWith(v => v.disk && sys(v)?.health)
  check('on: the first speeds at once (two readings a second apart), and health without admin', V.disk.first === false && sys(V).bars.length === 1 && sys(V).health === '96%' && sys(V).hc === 'ok' && sys(V).wear === '4%' && V.disk.win && sys(V).model === 'Pretend NVMe' && V.disk.drives?.length === 1, JSON.stringify(V.disk).slice(0, 300))
  const DISK = `${HOME}/.claude/crew-map/disk2.json`
  const shared = JSON.parse(files.get(DISK))
  const LOCK = `${HOME}/.claude/crew-map/disk2.lock`
  const KEY = shared.drives[0].key
  check('one shared file for the machine: the drives, raw counters, health, a log; its lock file gone after', shared.raw?.drives?.[KEY] && shared.health?.[KEY]?.pct === 96 && shared.log.length === 2 && !files.has(LOCK), JSON.stringify(shared).slice(0, 300))
  // Another chat sampled 6 minutes ago: due. A chat holding the lock now: not ours to sample.
  put(DISK, JSON.stringify({ ...shared, raw: { ...shared.raw, at: Date.now() - 6 * 60_000, drives: { [KEY]: { ...shared.raw.drives[KEY], w: shared.raw.drives[KEY].w - 360 * 50 * MB } } } }))
  put(LOCK, JSON.stringify({ by: 'local_other', at: Date.now() }))
  const before = runs.filter(r => r === 'powershell.exe').length
  await press(V.disk.now)
  await wait(700)
  check('another chat holds the lock file: this one samples nothing, and leaves it', runs.filter(r => r === 'powershell.exe').length === before && files.has(LOCK))
  // A lock 3 minutes old is a sampler that died: taken over (at the version seen), then removed.
  mt.set(LOCK, Date.now() - 3 * 60_000)
  await press(V.disk.now)
  await viewWith(v => v.disk && sys(v).bars.length === 2)
  check('due: a sample, its speeds and a bar', sys(V).bars.length === 2 && Number(sys(V).w) >= 50 && V.disk.nextAt > Date.now(), JSON.stringify(V.disk).slice(0, 400))
  check('a sample is one short command each time (nothing left running); the stale lock gone', runs.filter(r => r === 'powershell.exe').length === before + 1 && !files.has(LOCK))
  // Two chats at once, however slow the writes: one samples. (Each its own copy of the sampler, one shared file.)
  // (This chat's own timers stop first: its 30 s check, quickened here, would sample before them.)
  for (const t of intervals) clearInterval(t)
  await wait(300)
  put(DISK, JSON.stringify({ ...JSON.parse(files.get(DISK)), raw: { ...shared.raw, at: Date.now() - 6 * 60_000 } }))
  const two = await Promise.all(['A', 'B'].map(async who => {
    const D = await import(`../.build/v115-unit.mjs?${who}`)
    D.bindDisk(HOME, `local_${who}`)
    const mine = []
    const slow = { ...$, fs: { ...$.fs, write: async (...x) => (await wait(who === 'A' ? 500 : 20), $.fs.write(...x)) }, process: { ...$.process, run: async argv => (mine.push(argv[0]), $.process.run(argv)) } }
    await wait(who === 'A' ? 0 : 420)
    await D.tickDisk(slow, true)
    return mine.filter(x => x === 'powershell.exe').length
  }))
  check('two chats at once, writes taking 500 ms (QA\'s race): one samples', two.filter(n => n > 0).length === 1 && !files.has(LOCK), JSON.stringify(two))
  // F2: a new chat (a fresh copy of the mod) with Disk watch on: its first view has the readings already shared.
  ac.abort()
  put(DISK, JSON.stringify({ ...JSON.parse(files.get(DISK)), raw: { ...shared.raw, at: Date.now() - 60_000 } }))
  const { register: register2 } = await import('../.build/crew-map.mjs?second')
  const hooks2 = []
  const $2 = { ...$, clock: { every: () => ({ cancel() {} }), after: (ms, fn) => (ms <= 500 ? setTimeout(fn, ms) : undefined, { cancel() {} }) }, store: { get: async k => (k === 'diskWatch' ? true : stored.get(k)), set: async () => {} } }
  register2((ev, m, fn) => (hooks2.push({ ev, m: fn ? m : {}, fn: fn ?? m }), { catch() {} }), {})
  const fire2 = (ev, e) => {
    const mine = hooks2.filter(r => r.ev === ev && Object.entries(r.m).every(([k, v]) => e[k] === v))
    const run = i => (i < mine.length ? mine[i].fn($2, e, x => run(i + 1, x)) : Promise.resolve({}))
    return run(0)
  }
  const ranBefore = runs.length
  await fire2('session.start', {})
  await fire2('command.run', { command: 'crew', args: '' })
  let url2 = ''
  for (let i = 0; i < 100 && !url2; i++) {
    await wait(50)
    url2 = JSON.stringify(await fire2('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'desktop', props: { bodyColumns: 100 }, viewport: { columns: 100 } })).match(/http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{24}\//)?.[0] ?? ''
  }
  await wait(300)
  const r2 = await fetch(`${url2}events`)
  const rd2 = r2.body.getReader()
  let got2 = ''
  let v2
  for (const until = Date.now() + 5000; Date.now() < until && !v2?.disk; ) {
    const r = await rd2.read()
    got2 += new TextDecoder().decode(r.value)
    const data = got2.split('\n\n').map(c => c.split('\n').find(l => l.startsWith('data: '))).filter(Boolean).pop()
    try { v2 = JSON.parse(data.slice(6)) } catch {}
  }
  await rd2.cancel().catch(() => {})
  check('a chat starting with Disk watch on: its first view has the shared readings, not "first reading"', v2?.disk && !v2.disk.first && v2.disk.drives.find(d => d.system)?.bars.length >= 1 && v2.disk.drives.find(d => d.system)?.health === '96%', JSON.stringify(v2?.disk ?? null).slice(0, 200))
  check('...and it ran nothing to show them', !runs.slice(ranBefore).includes('powershell.exe'))
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${String(err?.stack ?? err).split("\n").slice(0, 4).join(" | ")}`)
}
done()
