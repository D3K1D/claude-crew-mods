// Chats working in this project that this chat did not start: listed from the app's whole chat list
// (one read gives the nested chats too), only those in the same repository (its worktrees included) or
// folder, not archived, the newest few; their files read as nested chats' are.
globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const el = name => props => ({ type: name, props })
const elements = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Select: el('Select'), Input: el('Input') }
const { register } = await import('../.build/crew-map.mjs')
let now = Date.parse('2031-01-01T10:00:00Z')
Date.now = () => now
const LIST = 'mcp__ccd_session_mgmt__list_sessions'
const at = m => new Date(now - m * 60_000).toISOString()
const row = (id, cwd, o = {}) => ({ sessionId: id, title: id, cwd, isArchived: false, isRunning: false, lastActivityAt: at(5), ...o })
// The whole list, as the app gives it (this chat left out).
const all = [
  row('local_kid', 'C:\\work\\game', { name: 'kid', startedBy: 'local_me', isRunning: true, lastActivityAt: at(1) }),
  row('local_same', 'C:\\work\\game', { isRunning: true, lastActivityAt: at(2) }),
  row('local_tree', 'C:\\work\\game\\.claude\\worktrees\\fix', { lastActivityAt: at(3) }),
  row('local_sub', 'C:\\work\\game\\tools', { lastActivityAt: at(4) }),
  row('local_other', 'C:\\work\\gamer', { lastActivityAt: at(1) }),
  row('local_away', 'D:\\elsewhere', { lastActivityAt: at(1) }),
  row('local_old', 'C:\\work\\game', { isArchived: true, lastActivityAt: at(1) }),
  ...Array.from({ length: 6 }, (_, i) => row(`local_more${i}`, 'C:\\work\\game', { lastActivityAt: at(10 + i) })),
]
const calls = []
const disk = new Map()
const timers = []
const afters = []
// Claude Code 2.1.341's list: rows also carry state, nestedUnder, live and pid; past about 50 KB a tool
// result is only a note naming the file that holds it.
let saved = false
const SAVED = 'C:\\home\\.claude\\projects\\C--work-game\\sid\\tool-results\\toolu_plugin_1.txt'
const answer = e => {
  const rows = e.linked ? all.filter(r => (r.startedBy ?? r.nestedUnder) === 'local_me') : all
  if (!saved || e.linked) return JSON.stringify(rows)
  disk.set(SAVED.replace(/\\/g, '/'), JSON.stringify(rows, null, 2))
  return `<persisted-output>\nOutput too large (52.3KB). Full output saved to: ${SAVED}\n\nPreview (first 2KB):\n${JSON.stringify(rows, null, 2).slice(0, 2000)}\n...\n</persisted-output>`
}
const $ = {
  command: { register: async () => {} },
  ui: { open: async () => {}, resolve: () => elements, toast: async () => {}, invalidate: () => {} },
  clock: { every: (ms, fn) => (timers.push({ ms, fn }), { cancel() {} }), after: (ms, fn) => (afters.push({ ms, fn }), { cancel() {} }) },
  fs: {
    read: async p => (disk.has(p) ? disk.get(p) : Promise.reject(new Error('none'))),
    exists: async p => disk.has(p),
    write: async (p, t) => void disk.set(p, t),
    list: async p => [...disk.keys()].filter(k => k.startsWith(`${p}/`) && !k.slice(p.length + 1).includes('/')).map(k => ({ name: k.slice(p.length + 1), kind: 'file', mtimeMs: 1 })),
  },
  store: { get: async () => undefined, set: async () => {} },
  // (A worktree of the repository: git names the main checkout's .git.)
  session: { cwd: async () => 'C:/work/game/.claude/worktrees/me', id: async () => 'cli-me' },
  env: { get: async n => ({ USERPROFILE: 'C:/home', CLAUDE_CODE_HOST_SESSION_ID: 'local_me', OS: 'Windows_NT' })[n] },
  state: { get: async () => ({ value: [] }) },
  process: { run: async ({ 0: cmd } = []) => (cmd === 'git' ? { exitCode: 0, stdout: 'C:/work/game/.git\n', stderr: '' } : { exitCode: 0, stdout: '', stderr: '' }) },
  tool: {
    check: async () => ({ decision: 'allow' }),
    call: async e => fire('tool.call', { ...e, tool_use_id: `p${calls.length}` }, async () => (calls.push(e), { result: {}, text: answer(e) })),
  },
}
// (process.run takes the argv itself.)
$.process.run = async argv => (argv[0] === 'git' ? { exitCode: 0, stdout: 'C:/work/game/.git\n', stderr: '' } : { exitCode: 0, stdout: '', stderr: '' })
const regs = []
register((ev, m, fn) => { regs.push({ ev, m: fn ? m : {}, fn: fn ?? m }); return { catch() {} } }, {})
const fire = (ev, e, bottom) => {
  const mine = regs.filter(r => r.ev === ev && Object.entries(r.m).every(([k, v]) => (v instanceof RegExp ? typeof e[k] === 'string' && v.test(e[k]) : e[k] === v)))
  const run = i => (i < mine.length ? mine[i].fn($, e, x => run(i + 1, x)) : bottom(e))
  return run(0)
}
const tick = () => new Promise(r => setTimeout(r, 40))
const crew = () => globalThis.__store.get('crew')
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }

try {
  await fire('session.start', {}, async () => ({}))
  for (let i = 0; i < 10 && !crew().siblings; i++) await tick()
  check('two small reads (this chat known by its app id): its family for the nested chats, the newest 40 for the project\'s', calls.length >= 2 && calls[0].linked === true && calls[0].limit === 50 && !calls[1].linked && calls[1].limit === 40, JSON.stringify(calls))
  check('the nested chats come from it as before', (crew().chats ?? []).map(x => x.id).join(',') === 'local_kid', JSON.stringify(crew().chats))
  const ids = (crew().siblings ?? []).map(x => x.id)
  check('same-project chats: the same folder, a worktree of the repository, a folder inside it', ['local_same', 'local_tree', 'local_sub'].every(x => ids.includes(x)), ids.join(','))
  check('...not a nested one (shown as nested), another project, a folder that only starts alike, or an archived chat', !['local_kid', 'local_other', 'local_away', 'local_old'].some(x => ids.includes(x)), ids.join(','))
  check('...every one at work or called to in the last day (the 6 limit is for older ones: see chat-order), newest first', ids.join(',') === 'local_same,local_tree,local_sub,local_more0,local_more1,local_more2,local_more3,local_more4,local_more5', ids.join(','))
  check('...each with its folder, running or not, and when last active', crew().siblings[0].running === true && crew().siblings[1].cwd === 'C:/work/game/.claude/worktrees/fix' && crew().siblings[0].at === now - 2 * 60_000)
  // Claude's own read of the whole list keeps them current too.
  all.push(row('local_new', 'C:\\work\\game', { lastActivityAt: at(0) }))
  await fire('tool.call', { tool: LIST_TOOL_NAME(), tool_use_id: 'mine', limit: 20 }, async () => ({ result: {}, text: JSON.stringify(all) }))
  check("Claude's own look at the list updates them", crew().siblings?.[0]?.id === 'local_new', (crew().siblings ?? []).map(x => x.id).join(','))
  // A project chat's Details: as a nested chat's, "a chat in this project".
  globalThis.__store.set('crew', { ...crew(), pane: { tab: 'claude', focus: 'chat-local_same' } })
  const t = await fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'terminal', props: { bodyColumns: 120, scroll: { bodyRows: 40 } }, viewport: { columns: 120 } }, async () => ({}))
  const said = JSON.stringify(t)
  check("a project chat's Details say it is a chat in this project", said.includes('a chat in this project') && said.includes('local_same'), said.slice(0, 300))
  check('...and never "under this chat" (a project chat sits at the top of the sidebar)', !said.includes('under this chat') && (!said.includes('Open it from') || said.includes('A chat in this project: open it from the sidebar.')), said.match(/.{0,40}sidebar.{0,40}/)?.[0])
  check('...and say where it works without its title again', said.includes('"C:/work/game"') && !said.includes('local_same · C:/work/game'), said.match(/.{80}C:\/work\/game.{20}/)?.[0])
  check('...and the project chats at work count in the header (three running, this chat idle)', said.includes('"● 3 working"'), said.match(/.{0,20}working.{0,20}/)?.[0])
  // A chat listed in this folder whose own file names another project stays out.
  disk.set('C:/home/.claude/crew-map/chats/local_same.json', JSON.stringify({ id: 'local_same', journal: 'same-sid', cwd: 'D:/elsewhere', root: 'D:/elsewhere', total: 0, done: 0, doing: '', at: now }))
  for (const t of timers.filter(t => t.ms === 4000)) await t.fn()
  await tick()
  const t2 = JSON.stringify(await fire('ui.render', { component: 'Pane', requestId: 'crew-map', surface: 'terminal', props: { bodyColumns: 120, scroll: { bodyRows: 40 } }, viewport: { columns: 120 } }, async () => ({})))
  check("a listed chat whose file names another project is not one of this project's", !t2.includes('a chat in this project'), t2.slice(0, 200))
  // 2.1.341: three chats started at once, in worktrees, listed with nestedUnder (no startedBy) and state;
  // the newest-40 answer too big, so only a note naming its file.
  const v2 = (id, tree, m) => ({ sessionId: id, title: `v2: ${tree}`, cwd: `C:\\work\\game\\.claude\\worktrees\\v2-${tree}`, branch: `claude/v2-${tree}`, isArchived: false, isRunning: true, state: 'working', nestedUnder: 'local_me', live: true, pid: 4000 + m, lastActivityAt: at(0) })
  all.unshift(v2('local_v2a', 'core', 1), v2('local_v2b', 'tools', 2), { ...v2('local_v2c', 'ui', 3), isRunning: false, state: 'needs_input' })
  all.push(row('local_late', 'C:\\work\\game', { isRunning: true, state: 'working', live: true, pid: 99, lastActivityAt: at(0) }))
  saved = true
  for (const t of timers.filter(t => t.ms === 15_000)) await t.fn()
  await tick()
  const kids = (crew().chats ?? []).map(x => x.id)
  check('2.1.341 list: chats started at once in worktrees show, found by nestedUnder', ['local_v2a', 'local_v2b', 'local_v2c', 'local_kid'].every(x => kids.includes(x)) && crew().chatsLive === true, kids.join(','))
  check('...one waiting on you counts as at work (state needs_input)', crew().chats.find(x => x.id === 'local_v2c')?.running === true)
  check('...and a list saved to a file is read from that file', (crew().siblings ?? []).some(x => x.id === 'local_late'), (crew().siblings ?? []).map(x => x.id).join(','))
  // A chat Claude starts can take seconds to show in the app's list: read again 1.5, 6 and 15 s on.
  afters.length = 0
  await fire('tool.call', { tool: 'mcp__ccd_session__start_session', tool_use_id: 'st1', title: 'v2: more' }, async () => ({ result: {}, text: '{"sessionId":"local_v2d"}' }))
  const waits = afters.map(x => x.ms)
  check('after a chat is started, the list is read again 1.5, 6 and 15 seconds on', [1500, 6000, 15_000].every(ms => waits.includes(ms)), waits.join(','))
} catch (err) {
  check(`no crash: ${String(err?.stack ?? err).slice(0, 400)}`, false)
}
function LIST_TOOL_NAME() { return LIST }
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
