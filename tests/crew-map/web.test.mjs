// The website: the mod starts its server (a real Node process here), the pane on the desktop says
// where it is, a page that connects gets the view, a press on the page reaches the mod, /crew asks
// Claude to open it, and nothing but this computer's own page can drive it.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'

globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const el = name => props => ({ type: name, props })
const elements = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Link: el('Link') }
const { register } = await import('../.build/crew-map.mjs')
const here = fileURLToPath(new URL('.', import.meta.url))
const hooks = {}
const children = []
const timers = []
const prompts = []
const later = []
const written = new Map()
const asked = []
const exports = []
const replies = []
const stored = new Map()
const $ = {
  command: { register: async () => {} },
  ui: { open: async () => {}, resolve: () => elements, toast: async () => {}, invalidate: () => {} },
  // (Short waits run at once, as the mod's wait for its website; the rest wait for the test.)
  clock: { every: (ms, fn) => (timers.push({ ms, fn }), { cancel() {} }), after: (ms, fn) => (ms <= 100 ? setTimeout(fn, ms) : later.push(fn), { cancel() {} }) },
  fs: {
    read: async p => (written.has(p) ? written.get(p) : 'line\n'),
    exists: async () => false,
    write: async (p, text) => void written.set(p, text),
    list: async p => (p.endsWith('.claude/crew-logs') ? [{ name: '2031-01-01-old-work-abcd1234.summary.md', mtimeMs: 1 }] : []),
  },
  model: { complete: async r => (asked.push(r), { isAnswered: true, text: '## Goal\nFix the loader.' }) },
  store: { get: async k => stored.get(k), set: async (k, v) => void stored.set(k, v) },
  // (Where auto-compaction runs, when asked for the breakdown: at 160k of a 200k window.)
  session: { surfaces: async () => ['desktop'], cwd: async () => 'C:/proj', id: async () => 'chat-web', usage: async a => (a?.breakdown ? { context: { window: 200000, breakdown: { autoCompactThreshold: 160000, isAutoCompactEnabled: true } }, rateLimits: [] } : { context: { window: 200000 }, rateLimits: [] }) },
  env: { get: async n => (n === 'OS' ? 'Windows_NT' : undefined) },
  state: { get: async () => ({ value: [], version: 0 }) },
  plugin: { root: join(here, '..', '..', 'crew-map') },
  process: {
    // (git only: a repository with one changed file, one new, one commit to push; no gh. Anything else fails, as before.)
    run: async argv => {
      // (Node on the PATH: the website's own.)
      if (argv[0] === 'node' && argv[1] === '-v') return { exitCode: 0, stdout: process.version + '\n', stderr: '' }
      if (argv[0] === 'gh') return { exitCode: 1, stdout: '', stderr: 'not found' }
      if (argv[0] !== 'git') throw new Error('no process here')
      const a = argv.join(' ')
      if (a.includes('status --porcelain=v2')) return { exitCode: 0, stdout: '# branch.oid abc\n# branch.head main\n# branch.upstream origin/main\n# branch.ab +1 -0\n1 .M N... 100644 100644 100644 a b src/loader.ts\n? new.txt\n', stderr: '' }
      if (a.includes('rev-parse --path-format=absolute --git-dir')) return { exitCode: 0, stdout: 'C:/proj/.git\nC:/proj/.git\nC:/proj\n', stderr: '' }
      if (a.includes('remote get-url origin')) return { exitCode: 0, stdout: 'https://github.com/acme/loader.git\n', stderr: '' }
      return { exitCode: 0, stdout: '', stderr: '' }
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
  prompt: { submit: async p => prompts.push(p) },
}
register((ev, m, fn) => {
  // (A command's hook by its name: /crew stays hooks['command.run'], others are command.run:<name>.)
  hooks[fn && m?.command && m.command !== 'crew' ? `${ev}:${m.command}` : ev] = fn ?? m
  return { catch() {} }
}, {})
let fails = 0
const check = (label, cond, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`)
}
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (fn, ms = 3000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(50)) if (await fn()) return true
  return false
}
const text = x => (typeof x === 'string' || typeof x === 'number' ? String(x) : (x?.props?.children ?? []).map(text).join(''))
const find = (x, pred, out = []) => {
  if (!x || typeof x !== 'object') return out
  if (pred(x)) out.push(x)
  for (const c of x.props?.children ?? []) find(c, pred, out)
  return out
}
const render = surface => hooks['ui.render']($, { surface, props: { bodyColumns: 100 }, viewport: { columns: 100 } })
const done = () => {
  for (const ch of children) ch.kill()
  console.log(`${fails} failing check(s)`)
  process.exit(fails ? 1 : 0)
}

try {
  await hooks['session.start']($, {}, async () => ({}))
  await wait(300)
  check('no website until it is asked for', !children.length)
  check('the desktop pane says how to open it, with no address yet', text(await render('desktop')).includes('Type /crew to open it beside the chat') && !find(await render('desktop'), x => x.type === 'Link').length, text(await render('desktop')).slice(0, 200))
  // The first /crew starts it.
  await hooks['command.run']($, { command: 'crew', args: '' }, async () => ({}))
  let link
  for (let i = 0; i < 100 && !link; i++) {
    await wait(50)
    link = find(await render('desktop'), x => x.type === 'Link')[0]
  }
  check('the mod starts its website, and the desktop pane shows where', !!link, link?.props?.href)
  const url = link?.props?.href ?? ''
  check('the address is this computer only, with a long random token', /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{24}\/$/.test(url), url)
  const pane = await render('desktop')
  check('the pane says how to open it: /crew', text(pane).includes('/crew'), text(pane).slice(0, 160))
  check('the terminal still draws the whole pane', text(await render('terminal')).includes('Activity'))

  const page = await fetch(url)
  const html = await page.text()
  check('the page loads', page.ok && html.includes('<title>Claude Crew</title>'))
  check('its script and styles load', (await fetch(`${url}app.js`)).ok && (await fetch(`${url}app.css`)).ok)
  const wrongToken = await fetch(url.replace(/[0-9a-f]{24}/, '0'.repeat(24)))
  check('a wrong token gets nothing', wrongToken.status === 404, String(wrongToken.status))
  const port = new URL(url).port
  const otherHost = await new Promise(res => {
    import('node:http').then(({ request }) => {
      const rq = request({ host: '127.0.0.1', port, path: new URL(url).pathname, headers: { host: 'evil.example' } }, r => res(r.statusCode))
      rq.end()
    })
  })
  check('a request naming another host is refused', otherHost === 403, String(otherHost))

  // A page connects: it gets the view.
  const ac = new AbortController()
  const stream = await fetch(`${url}events`, { signal: ac.signal })
  const reader = stream.body.getReader()
  let got = ''
  // Everything the page is sent, as it comes (a read left waiting would swallow what arrives next).
  void (async () => {
    for (let r = await reader.read(); !r.done; r = await reader.read()) got += new TextDecoder().decode(r.value)
  })().catch(() => {})
  const viewWith = async ok => { for (let i = 0; i < 30; i++) { const x = await nextView(); if (!x || ok(x)) return x } }
  const nextView = async () => {
    const until = Date.now() + 4000
    while (Date.now() < until) {
      const at = got.indexOf('\n\n')
      if (at >= 0) {
        const chunk = got.slice(0, at)
        got = got.slice(at + 2)
        const data = chunk.split('\n').find(l => l.startsWith('data: '))
        // An export (the whole log for the page to copy or save) is kept apart from the views.
        if (data && chunk.startsWith('event: export')) exports.push(JSON.parse(data.slice(6)))
        else if (data && chunk.startsWith('event: reply')) replies.push(JSON.parse(data.slice(6)))
        else if (data) return JSON.parse(data.slice(6))
        continue
      }
      await wait(30)
    }
    return null
  }
  let v = await nextView()
  check('a page that connects gets the view', !!v && Array.isArray(v.rows), v ? Object.keys(v).join(',') : 'nothing')
  check('the view has the main Claude, idle', v?.rows?.[0]?.name === 'Claude' && v.rows[0].state === 'idle', JSON.stringify(v?.rows?.[0] ?? {}).slice(0, 120))
  check('and the tabs, Activity shown', v?.tab === 'activity' && v.tabs.some(t => t.t === 'Activity' && t.on))
  check('its card has a context slot, empty until a model request measures it (-1), in clay', v?.rows?.[0]?.ctx === -1 && v.rows[0].hue === 'h0', JSON.stringify(v?.rows?.[0] ?? {}).slice(0, 160))

  // Work happens: the next send has it.
  await hooks['turn.start']($, { text: 'Fix the loader', turnId: 'T1' }, async () => ({ turnId: 'T1' }))
  await hooks['tool.call']($, { tool_use_id: 'a1', tool: 'Read', file_path: 'C:/proj/src/loader.ts' }, async () => ({ text: 'ok' }))
  const pub = timers.find(t => t.ms === 800)
  check('the mod sends the view on a timer', !!pub)
  await pub?.fn()
  await wait(100)
  v = await nextView()
  check('the read shows in the log', v?.log?.some(l => /loader\.ts/.test(l.text)), JSON.stringify(v?.log?.map(l => l.text) ?? []).slice(0, 200))
  check('and in Touched', v?.touched?.folders?.some(d => d.files.some(f => f.name === 'loader.ts')), JSON.stringify(v?.touched ?? {}).slice(0, 200))
  const same = got
  await pub?.fn()
  await wait(150)
  check('nothing is sent when nothing changed', got === same)

  // A press on the page: the Files tab.
  const files = v?.tabs?.find(t => t.label === 'All files')
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: files?.act }) })
  let pane2
  for (let i = 0; i < 40; i++) {
    await wait(50)
    pane2 = globalThis.__store.get('crew')?.pane
    if (pane2?.tab === 'files') break
  }
  check('a press on the page reaches the mod (Files tab)', pane2?.tab === 'files', JSON.stringify(pane2))
  v = await nextView()
  check('and the page gets the Files view back', v?.tab === 'files' && v.lines.some(l => l.segs.some(s => s.t === 'loader.ts')), v?.tab)
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: 'nope' }) })
  await wait(150)
  check('an id the mod never gave does nothing', globalThis.__store.get('crew')?.pane?.tab === 'files')

  // Settings' budget box and editor list.
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ set: { budget: 12, editor: 'cursor' } }) })
  await until(() => globalThis.__store.get('crew')?.editor === 'cursor')
  check('the budget typed on the page is set', globalThis.__store.get('crew')?.budget === 12, String(globalThis.__store.get('crew')?.budget))
  check('and the editor picked', globalThis.__store.get('crew')?.editor === 'cursor')
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ set: { budget: -5, editor: 'calc.exe' } }) })
  await wait(200)
  check('a budget or editor the list does not offer is ignored', globalThis.__store.get('crew')?.budget === 12 && globalThis.__store.get('crew')?.editor === 'cursor')
  // Save log, a list on the page: Manual or After each task.
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ set: { autoSave: true } }) })
  await until(() => globalThis.__store.get('crew')?.autoSave === true)
  check('Save log picked "After each task" on the page: saved after each task', globalThis.__store.get('crew')?.autoSave === true, JSON.stringify(globalThis.__store.get('crew') ?? {}).slice(0, 300))
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ set: { autoSave: 'yes' } }) })
  await wait(200)
  check('...a value the list does not offer is ignored', globalThis.__store.get('crew')?.autoSave === true)
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ set: { autoSave: false } }) })
  await until(() => globalThis.__store.get('crew')?.autoSave === false)

  // A Claude's Details: its Log comes as log lines (the page draws them as Activity's), oldest first.
  await hooks['tool.call']($, { tool_use_id: 'a2', tool: 'Read', file_path: 'C:/proj/src/other.ts' }, async () => ({ text: 'ok' }))
  await pub?.fn()
  let vdet = await nextView()
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: vdet?.rows?.[0]?.details }) })
  for (let i = 0; i < 8 && vdet?.tab !== 'claude'; i++) {
    await pub?.fn()
    vdet = (await nextView()) ?? vdet
  }
  const dlog = vdet?.detail?.lines ?? []
  const atOf = t => dlog.findIndex(l => l.text.includes(t))
  check("a Claude's Details bring its Log as log lines, oldest first", vdet?.tab === 'claude' && atOf('loader.ts') >= 0 && atOf('loader.ts') < atOf('other.ts') && dlog.every(l => l.key && l.time), JSON.stringify(dlog.map(l => l.text)))
  check('...with none saved before them, and not also as Details rows', vdet?.detail?.left === 0 && !JSON.stringify(vdet?.lines ?? []).includes('other.ts'), JSON.stringify(vdet?.detail?.left))
  v = vdet

  // An MCP tool: in the log with its own icon.
  await hooks['tool.call']($, { tool_use_id: 'm1', tool: 'mcp__github__create_issue', title: 'Loader fails offline' }, async () => ({ text: 'ok' }))
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: v?.tabs?.find(t => t.t === 'Activity')?.act }) })
  await pub?.fn()
  let va
  for (let i = 0; i < 6 && !(va?.tab === 'activity' && va.log?.some(l => l.kind === 'mcp')); i++) {
    await pub?.fn()
    va = (await nextView()) ?? va
  }
  const mcp = va?.log?.find(l => l.kind === 'mcp')
  check('an MCP tool call is in the log, with the MCP icon', !!mcp, JSON.stringify(va?.log?.map(l => [l.kind, l.text]) ?? []).slice(0, 300))
  check('the page has the MCP icon to draw', !!va?.icons?.mcp)

  // An action opened: what came of it, asked for by the page (kept small, not sent with every view).
  await hooks['tool.call']($, { tool_use_id: 'e1', tool: 'Edit', file_path: 'C:/proj/src/loader.ts', old_string: 'a\nold line\nb', new_string: 'a\nnew line\nb' }, async () => ({ text: 'ok' }))
  await hooks['tool.call']($, { tool_use_id: 'b9', tool: 'Bash', command: 'npm run build', description: 'Build it' }, async () => ({ isError: true, text: `${'noise\n'.repeat(4000)}error TS2304: Cannot find name 'x'\nExit code 2` }))
  let vd
  for (let i = 0; i < 6 && !vd?.log?.some(l => l.bad); i++) {
    await pub?.fn()
    vd = (await nextView()) ?? vd
  }
  const edit = vd?.log?.find(l => l.kind === 'edit')
  const build = vd?.log?.find(l => l.bad)
  check('an edit can be opened (more), a failed command is marked bad', edit?.more === true && build?.more === true && build.kind === 'shell', JSON.stringify([edit, build]).slice(0, 300))
  check('the view carries no diff or output itself', !JSON.stringify(vd).includes('old line') && !JSON.stringify(vd).includes('TS2304'))
  const kept = globalThis.__store.get('crew')?.log.find(l => l.call === 'b9')
  check('what is kept of a long output is capped', !!kept?.more && kept.more.length <= 1200, String(kept?.more?.length))
  const ask = async msg => {
    replies.length = 0
    await fetch(`${url}act`, { method: 'POST', body: JSON.stringify(msg) })
    for (let i = 0; i < 20 && !replies.length; i++) await nextView()
    return replies[0]
  }
  const opened = await ask({ open: edit?.key })
  check('opening the edit gets its file, +added −removed, and its diff', opened?.open?.key === edit?.key && /^src\/loader\.ts \+1 −1\n/.test(opened.open.text) && /- old line/.test(opened.open.text) && /\+ new line/.test(opened.open.text), JSON.stringify(opened))
  check('with an Open diff to press', typeof opened?.open?.act === 'string' && opened.open.act.length > 0)
  const openedB = await ask({ open: build?.key })
  check('opening the failed build gets the command, the end of its output, and how it ended', /^\$ npm run build\n… \d+ earlier lines\n/.test(openedB?.open?.text) && /TS2304/.test(openedB.open.text) && /\n✕ Exit 2 · \d/.test(openedB.open.text), String(openedB?.open?.text).slice(0, 200))
  // Older lines: the page asks for the lines before its oldest, from the journal on disk.
  await timers.find(t => t.ms === 3000)?.fn()
  await pub?.fn()
  const vo = await nextView()
  check('the view says how many lines are saved before its oldest', vo?.older && typeof vo.older.left === 'number' && /^\d\d:\d\d$/.test(vo.older.first), JSON.stringify(vo?.older))
  const old = await ask({ older: edit?.at })
  check('the page can load older lines from the journal', old?.older?.before === edit?.at && old.older.lines.some(l => /loader\.ts/.test(l.text)) && old.older.lines.every(l => l.at < edit.at) && old.older.end === true, JSON.stringify(old).slice(0, 200))
  // A running call: its timer counts on the page, the view stays the same each second.
  let finish
  const running = hooks['tool.call']($, { tool_use_id: 'r1', tool: 'Bash', command: 'sleep 5', description: 'Wait a while' }, () => new Promise(r => (finish = r)))
  await wait(50)
  let vr
  for (let i = 0; i < 4; i++) {
    await pub?.fn()
    vr = (await nextView()) ?? vr
  }
  check('a running line is marked for the page to time', vr?.log?.some(l => l.run && !l.dur) && JSON.stringify(vr.rows).includes('\uE000'), JSON.stringify(vr?.rows?.[0] ?? {}).slice(0, 200))
  const still = got
  await wait(1100)
  await pub?.fn()
  await wait(150)
  check('and nothing is sent as the seconds pass', got === still)
  finish({ text: 'ok' })
  await running

  // The whole log: copied on the page, and saved in the project with a summary beside it.
  // (Claude said a secret: the log keeps it; what leaves Crew's folder doesn't.)
  const tok = ['gh', 'p_', 'a1B2c3D4e5'.repeat(4)].join('')
  await hooks['session.append']($, { door: 'response', message: { role: 'assistant', content: [{ type: 'text', text: `Run it with GITHUB_TOKEN=${tok} set` }] }, origin: {}, uuid: 'u' }, async () => ({}))
  check("Crew's own record keeps what Claude said as it was", globalThis.__store.get('crew')?.log.some(l => (l.full ?? l.text).includes(tok)), JSON.stringify(globalThis.__store.get('crew')?.log.slice(-1)))
  // On the page: the secret between the marks the page draws masked (a click shows it), the rest as said.
  await pub?.fn()
  const vs = await viewWith(x => JSON.stringify(x.log ?? []).includes('GITHUB_TOKEN='))
  const ls = (vs?.log ?? []).find(l => l.text.includes('GITHUB_TOKEN='))
  check('the page is sent the secret marked, to draw masked', ls?.text.includes(`GITHUB_TOKEN=\uE002${tok}\uE003 set`), `${vs ? Object.keys(vs).join(',') : 'no view'} ${JSON.stringify(ls ?? (vs?.log ?? []).slice(-2))}`.slice(0, 700))
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: va?.logActs?.copy }) })
  for (let i = 0; i < 20 && !exports.length; i++) await nextView()
  check('Copy sends the page the whole log as Markdown', exports[0]?.how === 'copy' && exports[0].text.startsWith('# Claude Crew log') && exports[0].text.includes('loader.ts'), String(exports[0]?.text).slice(0, 160))
  check("...with the secret a command held hidden, and a line saying so", !exports[0]?.text.includes(tok) && exports[0]?.text.includes('GITHUB_TOKEN=[hidden] set') && /\n- 1 secret hidden \(keys, tokens and passwords show as \[hidden\]\)\n\n## Activity/.test(exports[0]?.text), String(exports[0]?.text).slice(0, 600))
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: va?.logActs?.save }) })
  await until(() => [...written.keys()].some(p => p.endsWith('.summary.md')))
  const saved = [...written.keys()].filter(p => p.includes('/.claude/crew-logs/'))
  check('Save writes the log into the project', saved.some(p => /\/\.claude\/crew-logs\/\d{4}-\d\d-\d\d-fix-the-loader-[\w-]+\.md$/.test(p) && !p.endsWith('.summary.md')), saved.join(' | '))
  check('and a summary beside it, from a cheaper model', saved.some(p => p.endsWith('.summary.md')) && asked[0]?.model === 'haiku', asked[0]?.model)
  check('the saved log and what the model is sent hide the secret too', [...written.entries()].filter(([p]) => p.includes('/.claude/crew-logs/')).every(([, t]) => !t.includes(tok)) && [...written.entries()].some(([p, t]) => !p.endsWith('.summary.md') && p.includes('/.claude/crew-logs/') && t.includes('1 secret hidden')) && !asked[0]?.prompt.includes(tok) && asked[0]?.prompt.includes('GITHUB_TOKEN=[hidden]'), asked[0]?.prompt?.slice(0, 300))
  check('the summary is what the model wrote', [...written.entries()].find(([p]) => p.endsWith('.summary.md'))?.[1]?.includes('Fix the loader.'))
  // Saved again: with nothing new, no model is asked; after a new line, only the lines since go with the summary.
  const saveAgain = async () => {
    const n = asked.length
    await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: va?.logActs?.save }) })
    await until(() => asked.length > n, 1500)
    await wait(100)
    return asked.slice(n)
  }
  check('saved again with nothing new: no model asked', !(await saveAgain()).length)
  await hooks['tool.call']($, { tool_use_id: 'n1', tool: 'Read', file_path: 'C:/proj/src/fresh.ts' }, async () => ({ text: 'ok' }))
  const [upd] = await saveAgain()
  check('after a new line: the summary so far and only the new lines are sent', /summary so far[\s\S]*Fix the loader\.[\s\S]*The log since[\s\S]*fresh\.ts/.test(upd?.prompt ?? '') && !/The log since[\s\S]*loader\.ts\*\*/.test(upd?.prompt ?? '') && !/Reading loader\.ts/.test((upd?.prompt ?? '').split('The log since')[1] ?? ''), String(upd?.prompt).slice(-400))
  const composed = await hooks['prompt.compose']($, {}, async () => ({ sections: [{ id: 'intro', text: 'x', scope: 'shared' }] }))
  check('new chats in the project are told where the saved logs are', composed.sections.some(s => s.id === 'crew-map:logs' && s.text.includes('.claude/crew-logs')), JSON.stringify(composed.sections.map(s => s.id)))

  // The repository card's data: owner/name, the branch, ahead, its changes as chips, no GitHub badges (no gh), Details.
  for (const t of timers.filter(t => t.ms === 5000)) await t.fn()
  await wait(50)
  await pub?.fn()
  await wait(100)
  // (The views sent before it are still queued: read on to the first with git.)
  const vg = await viewWith(x => !!x.git)
  const gc = vg?.git
  check('the repository card: owner/name, its name alone, the branch, one to push', gc?.repo === 'acme/loader' && gc.repoN === 'loader' && gc.origin === 'github.com/acme/loader' && gc.branch === 'main' && gc.ahead === 1 && !gc.behind, JSON.stringify(gc)?.slice(0, 300))
  check('...its changes as chips ("new" wide only), no badges without gh, and Details opening the Git tab', JSON.stringify(gc?.chips) === JSON.stringify([{ t: '1 changed', n: '1 ~', role: 'text' }, { t: '1 new', n: '', role: 'dim' }]) && gc.badges.length === 0 && typeof gc.act === 'string' && gc.open === false, JSON.stringify(gc)?.slice(0, 400))
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: gc?.act }) })
  await wait(50)
  await pub?.fn()
  await wait(100)
  const vt = await viewWith(x => x.tab === 'git')
  check('...Details opens the Git tab, named for the repository ("Git" at 450 px); the card says Hide', vt?.tab === 'git' && vt.git?.open === true && vt.tabs.some(t => t.t === 'loader ✕' && t.n === 'Git ✕' && t.on), JSON.stringify(vt?.tabs)?.slice(0, 300))
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: vt?.git?.act }) })
  await wait(50)

  // Details' Asked and Messages: what the Claude was asked, whole, and its replies (each turn's answer, the last 10).
  await hooks['turn.start']($, { text: 'Fix the loader.\nKeep the live adapter.', turnId: 'T5' }, async () => ({ turnId: 'T5' }))
  await hooks['turn.complete']($, { reason: 'answer', answer: 'Fixed it.\n\n- loader reads fixtures', durationMs: 1, isAborted: false, turnId: 'T5' }, async () => ({ text: 'ok' }))
  const me = () => globalThis.__store.get('crew')?.agents.find(a => a.id === 'main')
  check('a turn: what it was asked kept whole, and its answer as a reply', me()?.asked?.text === 'Fix the loader.\nKeep the live adapter.' && me()?.replies?.at(-1)?.text === 'Fixed it.\n\n- loader reads fixtures', JSON.stringify({ asked: me()?.asked, replies: me()?.replies }).slice(0, 300))
  for (let i = 0; i < 12; i++) await hooks['turn.complete']($, { reason: 'answer', answer: `reply ${i}`, durationMs: 1, isAborted: false, turnId: `R${i}` }, async () => ({ text: 'ok' }))
  check('...the last 10 only', me()?.replies?.length === 10 && me().replies[9].text === 'reply 11' && me().replies[0].text === 'reply 2', JSON.stringify(me()?.replies?.map(r => r.text)))

  // Usage limits, the prompt cache and where auto-compaction runs, from the engine's measure.
  const soon = new Date(Date.now() + 2 * 3_600_000).toISOString()
  const later3d = new Date(Date.now() + 3 * 86_400_000).toISOString()
  const limits = [{ kind: 'five_hour', percentUsed: 42.3, resetsAt: soon }, { kind: 'seven_day', percentUsed: 81, resetsAt: later3d }, { kind: 'spend_limit', percentUsed: 96.5 }]
  // An engine that doesn't report its cache: Crew's guess from the last request (1 h on a subscription).
  await hooks['session.measure']($, { context: { tokens: 120000, window: 200000, percent: 60 }, rateLimits: limits, changed: ['context', 'rateLimits'] }, async () => ({ changed: [] }))
  await until(() => me()?.compact?.at === 160000)
  await pub?.fn()
  const vlim = await viewWith(x => x.rows?.find(r => r.id === 'main')?.cache)
  const mlim = vlim?.rows?.find(r => r.id === 'main')
  check('no cache reported: a guess from the last request, 1 h on a subscription, marked a guess', mlim?.cache?.guess === true && mlim.cache.ttl === '1h' && Math.abs(mlim.cache.exp - (me()?.ctx?.at + 3_600_000)) < 5 && /^\$\d/.test(mlim.cache.next), JSON.stringify(mlim?.cache))
  check('the limits: name, short name, whole percent, colour from 80% (amber) and 95% (red), when each resets', JSON.stringify(vlim?.limits?.map(l => [l.name, l.short, l.pct, l.role])) === JSON.stringify([['5-hour', '5h', 42, ''], ['week', 'wk', 81, 'amber'], ['spend', '$', 97, 'red']]) && /^\d{1,2}:\d\d [ap]m$/.test(vlim.limits[0].reset) && /^[A-Z][a-z]{2}$/.test(vlim.limits[1].reset) && vlim.limits[2].reset === '', JSON.stringify(vlim?.limits))
  check("...each limit's tooltip has the decimal and the reset", /^5-hour limit: 42\.3% used · resets \d{1,2}:\d\d [ap]m$/.test(vlim?.limits?.[0]?.title ?? '') && vlim.limits[2].title === 'Spend limit: 96.5% used', JSON.stringify(vlim?.limits?.map(l => l.title)))
  check('where auto-compaction runs, as a share of the window: 80%', mlim?.cpt === 80 && !mlim.cptOff, JSON.stringify({ cpt: mlim?.cpt }))
  check("the header's cost is marked an estimate (no total from Claude Code here)", typeof vlim?.head?.costEst === 'string' && /list prices/.test(vlim.head.costEst), JSON.stringify(vlim?.head))
  // The engine's own cache: warm until it says, at its TTL; no guess.
  const exp = Date.now() + 12 * 60_000
  await hooks['session.measure']($, { context: { tokens: 120000, window: 200000, percent: 60 }, rateLimits: limits, promptCache: { isWarm: true, expiresAt: exp, ttl: '5m' }, changed: ['promptCache'] }, async () => ({ changed: [] }))
  await until(() => me()?.cache?.exp === exp)
  await pub?.fn()
  const vc = await viewWith(x => x.rows?.find(r => r.id === 'main')?.cache?.exp === exp)
  const mc = vc?.rows?.find(r => r.id === 'main')
  check("the engine's cache: warm until its expiry, its TTL, no guess; the next message cold and warm at list prices", mc?.cache?.exp === exp && mc.cache.ttl === '5m' && !mc.cache.guess && mc.cache.next === '$0.60' && mc.cache.warm === '$0.02', JSON.stringify(mc?.cache))
  await hooks['session.measure']($, { context: { tokens: 120000, window: 200000, percent: 60 }, rateLimits: [], promptCache: { isWarm: false, ttl: '5m' }, changed: ['promptCache', 'rateLimits'] }, async () => ({ changed: [] }))
  await until(() => me()?.cache?.exp === 0)
  await pub?.fn()
  const vk = await viewWith(x => x.rows?.find(r => r.id === 'main')?.cache?.exp === 0)
  check('...cold: no expiry; and no limits reported: none in the view', vk?.rows?.find(r => r.id === 'main')?.cache?.exp === 0 && vk.limits.length === 0, JSON.stringify({ cache: vk?.rows?.[0]?.cache, limits: vk?.limits }))
  await pub?.fn()
  await wait(100)
  // (The newest view: its presses are the ones the mod knows now.)
  let vme
  while (got.includes('\n\n')) vme = (await nextView()) ?? vme
  vme = vme ?? vk
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: vme?.rows?.find(r => r.id === 'main')?.details }) })
  await wait(50)
  await pub?.fn()
  await wait(100)
  const vda = await viewWith(x => x.tab === 'claude')
  const askedLine = (vda?.lines ?? []).find(l => l.asked)
  check("the website's Details: Asked as a fold with the whole text and when", askedLine?.asked?.key === 'main' && askedLine.asked.text === 'Fix the loader.\nKeep the live adapter.' && /^\d\d:\d\d$/.test(askedLine.asked.when), JSON.stringify(askedLine)?.slice(0, 200))
  const costL = (vda?.lines ?? []).find(l => l.segs?.some(s => s.bar !== undefined))
  check("Details' cost before any usage is known: \"—\" (no ≈), and \"— tokens\"; its context bar with a tick where auto-compaction runs, amber from 60% of it", costL?.segs?.[0]?.t === '—' && !costL.segs[0].est && costL.segs[1]?.t === '· — tokens · context' && costL.segs.some(s => s.bar === 0.6 && s.tick === 0.8 && s.role === 'amber' && s.tip === '60% · compacts at 80%') && costL.segs.some(s => s.t === '· compacts at 80%' && s.nt === '· at 80%' && s.role === 'faint'), JSON.stringify(costL?.segs))
  check('...and Messages: its replies, oldest first, each with its time', vda?.detail?.replies?.length === 10 && vda.detail.replies[9].text === 'reply 11' && /^\d\d:\d\d:\d\d$/.test(vda.detail.replies[0].time), JSON.stringify(vda?.detail?.replies?.slice(-1)))
  await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: vda?.tabs?.find(t => t.t === 'Activity')?.act }) })
  // (The person's task again, for the checks after this.)
  await hooks['turn.start']($, { text: 'Fix the loader', turnId: 'T6' }, async () => ({ turnId: 'T6' }))
  await wait(50)

  // /crew asks Claude to open it in the browser pane once the command is done, and shows the address.
  const r = await hooks['command.run']($, { command: 'crew', args: '' }, async () => ({}))
  check('/crew shows the address, to click if it does not open', String(r?.text).includes(url), String(r?.text))
  check('and asks nothing while the command still runs', !prompts.length, JSON.stringify(prompts))
  await later.splice(0).reduce((p, fn) => p.then(fn), Promise.resolve())
  await wait(20)
  check('then asks Claude to open it in the browser pane, and show the pane', prompts.some(p => p.text.includes(url) && p.text.includes('preview_start') && p.text.includes('show_pane') && p.asUser), JSON.stringify(prompts))
  // That turn is not a task: the log calls it a note, and the last task stays the person's.
  await hooks['turn.start']($, { text: prompts[0]?.text ?? '', turnId: 'T9' }, async () => ({ turnId: 'T9' }))
  check("/crew's turn keeps the person's goal", globalThis.__store.get('crew')?.agents.find(a => a.id === 'main')?.goal === 'Fix the loader', globalThis.__store.get('crew')?.agents.find(a => a.id === 'main')?.goal)

  // The website stops while a page has it open (as after the PC slept): it comes back at the same address.
  const linkNow = async () => find(await render('desktop'), x => x.type === 'Link')[0]?.props?.href ?? ''
  const servers = children.length
  children[servers - 1].kill()
  await until(async () => !(await linkNow()))
  await later.splice(0).reduce((p, fn) => p.then(fn), Promise.resolve())
  await until(async () => (await linkNow()) === url, 5000)
  check('stopped while a page had it open: it starts again, at the same address', children.length === servers + 1 && (await linkNow()) === url, `${servers} then ${children.length}: ${await linkNow()}`)

  // Keep the page's address for a look in a real browser (tests/.build/web-url.txt), then stop.
  writeFileSync(join(here, '..', '.build', 'web-url.txt'), url)
  if (process.env.CREW_WEB_HOLD) {
    console.log(`holding ${url}`)
    await fetch(`${url}act`, { method: 'POST', body: JSON.stringify({ id: v?.tabs?.find(t => t.t === 'Activity')?.act }) })
    await wait(Number(process.env.CREW_WEB_HOLD))
  }
  ac.abort()
} catch (err) {
  check(`no crash: ${String(err?.stack ?? err).slice(0, 300)}`, false)
}
done()
