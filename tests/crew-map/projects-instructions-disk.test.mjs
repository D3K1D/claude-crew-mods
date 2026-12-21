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
check('the reminder, plain and short', U.reminderText('Sam') === 'Please follow CLAUDE.md: say "Sam" in every reply to me.')

// ── Disk watch: one sample from two readings ──
const MB = 1024 * 1024
const s = U.sampleOf({ at: 0, r: 0, w: 0, procs: { 7: 100 * MB, 8: 0 } }, { r: 300 * 120 * MB, w: 300 * 150 * MB, procs: [{ pid: 7, proc: 'node.exe', w: 100 * MB + 300 * 140 * MB, cmd: 'node build.mjs' }, { pid: 8, proc: 'git.exe', w: 0, cmd: 'git status' }, { pid: 9, proc: 'new.exe', w: 5 * MB, cmd: 'new' }] }, 300_000)
check('a sample: the average read and write speed since the last (MB/s)', s.r === 120 && s.w === 150, JSON.stringify(s))
check('...its writers: by bytes written since the last, none for one not seen before or that wrote nothing', s.writers.length === 1 && s.writers[0].pid === 7 && s.writers[0].mbs === 140, JSON.stringify(s.writers))
check('heavy writing is 100 MB/s or more, averaged over a sample', U.HEAVY_MBS === 100)
const tree = [{ pid: 1, ppid: 0, n: 'claude' }, { pid: 2, ppid: 1, n: 'bash' }, { pid: 3, ppid: 2, n: 'node' }, { pid: 4, ppid: 0, n: 'other' }, { pid: 5, ppid: 4, n: 'npm' }, { pid: 6, ppid: 3, n: 'claude' }]
check('writers are only what Claude started: its descendants, not Claude itself or anything else', JSON.stringify(U.descendants(tree, x => x.n === 'claude').map(x => x.pid)) === '[2,3]')

// ── The mod, with its website ──
const HOME = 'C:/home'
const files = new Map()
const mt = new Map()
const put = (p, t, at = Date.now()) => (files.set(p, t), mt.set(p, at))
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
    write: async (p, t) => put(p, t),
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
        if (sc.includes('Win32_PerfRawData')) return { exitCode: 0, stdout: JSON.stringify({ r: 1e9 + runs.length * 1e6, w: 2e9 + runs.length * 3e6, procs: [[42, 'node.exe', 5e8, 'node build.mjs']] }), stderr: '' }
        if (sc.includes('Get-StorageReliabilityCounter')) return { exitCode: 0, stdout: JSON.stringify({ drive: 'C:', model: 'Pretend NVMe', size: 1e12, bus: 'NVMe', err: 'admin' }), stderr: '' }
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
const reminders = () => prompts.filter(t => t.startsWith('Please follow CLAUDE.md')).length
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

  // The check: a reply to the person without the name.
  const end = (answer, o = {}) => fire('turn.complete', { reason: 'answer', answer, ...o })
  await end('All done: the tests pass.')
  await wait(150)
  check('a reply without the name: flagged, and logged', crew().nameFlag?.misses === 1 && crew().log.some(l => l.text === '⚑ Missed your name in a reply to you'), JSON.stringify(crew().nameFlag))
  await press(tabAct('Activity') ?? V.tabs[0].act)
  const flagged = await viewWith(v => v.rows?.find(r => r.id === 'main')?.flag)
  check('...the main card shows the flag', flagged?.rows.find(r => r.id === 'main')?.flag === 'missed')
  await runLater()
  check('...once idle, one reminder; the flag says so', reminders() === 1 && prompts.includes(U.reminderText('Robin')) && crew().nameFlag?.did === 'reminded' && crew().log.some(l => l.text === '⟳ Reminded: say "Robin" in every reply'), JSON.stringify(prompts))
  await fire('prompt.submit', { text: U.reminderText('Robin'), origin: { kind: 'plugin', name: 'crew-map' } })
  await fire('turn.start', { text: U.reminderText('Robin') })
  await end('')
  await wait(100)
  await runLater()
  check('the turn the reminder caused, tools only: left alone (no miss, nothing sent)', crew().nameFlag?.misses === 1 && reminders() === 1, JSON.stringify({ f: crew().nameFlag, prompts }))
  await end('Fixed. Anything else, robin?')
  await wait(100)
  check('a reply with the name (any case): the flag clears', !crew().nameFlag)
  // Two misses in a row: the second compacts, then reminds.
  await fire('prompt.submit', { text: 'next', origin: { kind: 'user' } })
  await end('Done.')
  await wait(100)
  await runLater()
  await fire('prompt.submit', { text: 'and this', origin: { kind: 'user' } })
  await end('Done again.')
  await wait(100)
  await runLater()
  check('missed again: compacted, then reminded', compacts.length === 1 && reminders() === 3 && crew().nameFlag?.did === 'compacted' && crew().log.some(l => l.text === '⚑ Missed your name again') && crew().log.some(l => l.text.startsWith('⋯ Compacted: missed twice')), `${compacts.length} ${prompts.length} ${JSON.stringify(crew().nameFlag)}` + JSON.stringify(crew().log.slice(-5).map(l => l.text)))
  // Crew's own reminders keep missing: after two in a row, only the flag (never a loop).
  await end('Still missing it.')
  await wait(100)
  await runLater()
  const sent = prompts.length
  await end('And again.')
  await wait(100)
  await runLater()
  check('never a loop: after two actions its own reminders caused, a miss is only flagged', prompts.length === sent && crew().nameFlag?.misses >= 4, `${sent} ${prompts.length}`)
  check('nothing wrote CLAUDE.md but Settings', writes() === w0)
  // Off: the line comes out (only it), the flag goes.
  await press(tabAct('Settings'))
  await viewWith(v => v.tab === 'settings' && v.settings?.nameOn)
  await press(V.settings.nameActs[0])
  await viewWith(v => v.settings && !v.settings.nameOn)
  check('off: only Crew\'s line removed; the flag cleared', files.get('C:/proj/CLAUDE.md') === '# Proj\n\nKeep it short.\n' && !crew().nameFlag, JSON.stringify(files.get('C:/proj/CLAUDE.md')))

  // ── C. Disk watch ──
  check('Disk watch off: no sample was taken (nothing ran)', !runs.includes('powershell.exe'))
  await press(V.settings.diskActs[1])
  await viewWith(v => v.disk && v.disk.why)
  check('on: a first reading now; the no-health state says why (Windows needs admin)', V.disk.first === true && V.disk.why === 'admin' && V.disk.win && V.disk.model === 'Pretend NVMe', JSON.stringify(V.disk).slice(0, 300))
  const shared = JSON.parse(files.get(`${HOME}/.claude/crew-map/disk.json`))
  check('one shared file for the machine: the raw counters, the health, a log; no lock left', shared.raw && shared.health?.why === 'admin' && shared.log.length === 2 && !shared.lock, JSON.stringify(shared).slice(0, 300))
  // Another chat sampled 6 minutes ago and holds no lock: due; a chat holding the lock now: not ours to sample.
  put(`${HOME}/.claude/crew-map/disk.json`, JSON.stringify({ ...shared, lock: { by: 'local_other', at: Date.now() }, raw: { ...shared.raw, at: Date.now() - 6 * 60_000, w: shared.raw.w - 360 * 50 * MB } }))
  const before = runs.filter(r => r === 'powershell.exe').length
  await press(V.disk.now)
  await wait(700)
  check('another chat holds the lock: this one samples nothing', runs.filter(r => r === 'powershell.exe').length === before)
  put(`${HOME}/.claude/crew-map/disk.json`, JSON.stringify({ ...shared, raw: { ...shared.raw, at: Date.now() - 6 * 60_000, w: shared.raw.w - 360 * 50 * MB } }))
  await press(V.disk.now)
  await viewWith(v => v.disk && !v.disk.first)
  check('due: a sample, its speeds and a bar', V.disk.bars.length === 1 && Number(V.disk.w) >= 50 && V.disk.nextAt > Date.now(), JSON.stringify(V.disk).slice(0, 400))
  check('a sample is one short command each time (nothing left running)', runs.filter(r => r === 'powershell.exe').length === before + 1)
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}
done()
