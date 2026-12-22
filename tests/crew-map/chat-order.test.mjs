// The order chats are listed in: needing you first, then the chats at work, each in the place it took when it
// started (a chat called joins at their top; another turn moves nothing), then the most recently active. Each level of nested chats on its own,
// a chat as recent as the newest chat under it; this project's other chats; other projects, by their newest chat.
// This chat's own Claude stays first. Pretend data only.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'chat-order-unit.mjs')
await build({
  stdin: { contents: "export { paneModel } from './model'\nexport { nested, others } from './web'\nexport { newestFirst, recency, siblingsOf, setFolder } from './track'\nexport { EMPTY } from './empty'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' },
  outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning',
})
const U = await import(`file://${out.replace(/\\/g, '/')}`)
const now = Date.parse('2031-03-01T12:00:00Z')
Date.now = () => now
const min = 60_000
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }

// ── The comparison and the tree on their own ──
const rec = (id, you, active, t) => ({ you, active, t, id })
const items = [
  { id: 'a', parent: '', r: rec('a', false, false, now - 10 * min) },
  { id: 'a1', parent: 'a', r: rec('a1', false, true, now - 5 * min) },
  { id: 'b', parent: '', r: rec('b', false, false, now - 2 * min) },
  { id: 'b1', parent: 'b', r: rec('b1', false, false, now - 20 * min) },
  { id: 'b2', parent: 'b', r: rec('b2', false, false, now - 1 * min) },
  { id: 'c', parent: '', r: rec('c', false, true, now - 30 * min) },
  { id: 'd', parent: '', r: rec('d', true, false, now - 60 * min) },
]
const ids = xs => xs.map(x => x.id).join(',')
check('needing you first, then at work by its turn (newest first), then the rest by last active; each chat followed by its own', ids(U.newestFirst(items, x => x.r)) === 'd,a,a1,c,b,b2,b1', ids(U.newestFirst(items, x => x.r)))
check('...a parent as recent as its newest child: idle Alpha rises above Charlie with its kid at work', ids(U.newestFirst(items, x => x.r)).indexOf('a') < ids(U.newestFirst(items, x => x.r)).indexOf('c'))
check('...a level sorted on its own: the kids under b newest first, still under b', /b,b2,b1/.test(ids(U.newestFirst(items, x => x.r))))
check('a tie (the same time): by id, the same each time', U.recency(rec('x', false, true, 5), rec('y', false, true, 5)) < 0 && U.recency(rec('y', false, true, 5), rec('x', false, true, 5)) > 0)
const loop = [{ id: 'p', parent: 'q', r: rec('p', false, false, 1) }, { id: 'q', parent: 'p', r: rec('q', false, false, 2) }]
check('a loop of parents: both kept, nothing lost', U.newestFirst(loop, x => x.r).length === 2)

// ── In the crew: nested chats, this project's chats, other projects ──
const row = (state, extra = {}) => ({ id: 'main', name: 'Claude', state, kind: state === 'you' ? 'you' : state === 'idle' ? 'idle' : 'msg', status: state, object: '', time: '', total: 0, done: 0, progress: 'busy', ...extra })
const file = (id, state, at, extra = {}) => ({ id, journal: `${id}-j`, total: 0, done: 0, doing: '', at: now, card: { cost: 0, tokens: 0, rows: [row(state)] }, ...(state === 'idle' ? { lastAt: at } : { turnAt: at, lastAt: now }), ...extra })
const chat = (id, title, parent, depth, running) => ({ id, title, name: '', parent, cwd: 'C:/work/game', branch: '', running, at: now - 90 * min, depth })
// The app's list (as chatsOf leaves it: alphabetical here, so the order checked is the crew's own).
const chats = [
  chat('local_a', 'Alpha', 'local_me', 1, false), chat('local_a1', 'Alpha kid', 'local_a', 2, true),
  chat('local_b', 'Bravo', 'local_me', 1, false), chat('local_b1', 'Bravo kid', 'local_b', 2, false),
  chat('local_c', 'Charlie', 'local_me', 1, true), chat('local_d', 'Delta', 'local_me', 1, true),
]
const nestedFile = {
  local_a: file('local_a', 'idle', now - 10 * min), local_a1: file('local_a1', 'work', now - 5 * min),
  local_b: file('local_b', 'idle', now - 2 * min), local_b1: file('local_b1', 'idle', now - 20 * min),
  local_c: file('local_c', 'work', now - 30 * min), local_d: file('local_d', 'you', now - 60 * min, { card: { cost: 0, tokens: 0, rows: [row('you', { ask: 'Allow it?' })] } }),
}
const siblings = [
  chat('local_s1', 'Sib idle', '', 0, false), chat('local_s2', 'Sib old work', '', 0, true), chat('local_s3', 'Sib new work', '', 0, true),
  chat('local_s4', 'Sib needs you', '', 0, true), chat('local_s5', 'Sib waiting', '', 0, true),
]
const sibFile = {
  local_s1: file('local_s1', 'idle', now - 3 * min), local_s2: file('local_s2', 'work', now - 40 * min), local_s3: file('local_s3', 'work', now - 2 * min),
  local_s4: file('local_s4', 'you', now - 120 * min, { card: { cost: 0, tokens: 0, rows: [row('you', { ask: 'Allow it?' })] } }), local_s5: file('local_s5', 'wait', now - 1 * min),
}
const setNested = () => {
  U.nested.clear()
  for (const [id, f] of Object.entries(nestedFile)) U.nested.set(id, { file: f, fileM: now, chunkM: new Map(), chunkLines: new Map(), lines: [] })
  for (const [id, f] of Object.entries(sibFile)) U.nested.set(id, { file: f, fileM: now, sibling: true, chunkM: new Map(), chunkLines: new Map(), lines: [] })
}
// Other projects: P1 one chat at work since 50 min; P2 a chat at work since 5 min with a kid waiting since 1 min, and one
// at work since 3 min; P3 a chat waiting since 2 min; P4 one that needs you (its turn 2 hours old).
const op = (id, root, state, at, extra = {}) => U.others.set(id, { file: file(id, state, at, { root, cwd: root, title: id, ...extra }), m: now })
const setOthers = () => {
  U.others.clear()
  op('local_p1', 'C:/qa/p1', 'work', now - 50 * min)
  op('local_p2x', 'C:/qa/p2', 'work', now - 5 * min, { kids: [{ id: 'local_p2y', parent: 'local_p2x' }] })
  op('local_p2y', 'C:/qa/p2', 'wait', now - 1 * min)
  op('local_p2z', 'C:/qa/p2', 'work', now - 3 * min)
  op('local_p3', 'C:/qa/p3', 'wait', now - 2 * min)
  op('local_p4', 'C:/qa/p4', 'you', now - 120 * min, { card: { cost: 0, tokens: 0, rows: [row('you', { ask: 'Allow it?' })] } })
}
const main = { id: 'main', name: 'Claude', state: 'work', kind: 'act', since: now - min, doing: 'Sorting', calls: 1, thoughts: [], actions: [], recent: [], todosDone: 0, todosTotal: 0, hue: 0, goal: 'Sort', startedAt: now - min }
const crewOf = focus => ({ ...U.EMPTY, agents: [main], chats, chatsLive: true, siblings, pane: { tab: 'claude', focus } })
const $ = { session: { cwd: async () => 'C:/work/game' }, state: { get: async () => ({ value: [] }) }, store: { get: async () => undefined, set: async () => {} }, env: { get: async () => undefined } }
const model = async () => U.paneModel($, 160, 700, true)
const order = m => m.rowsP.map(r => r.id.replace(/^chat-local_/, '')).join(',')

try {
  setNested()
  setOthers()
  globalThis.__store.set('crew', crewOf('chat-local_c'))
  let m = await model()
  check("this chat's Claude first; then its chats: needing you, then Alpha (its kid at work, newest turn), Charlie, then idle Bravo and its kid", order(m) === 'd,main,a,a1,c,b,b1', order(m))
  check('...needing you pinned first (before Claude, as before)', order(m).startsWith('d,'), order(m))
  check('...each nested chat one step in under its own', m.rowsP.find(r => r.id === 'chat-local_a1')?.depth === 2 && m.rowsP.find(r => r.id === 'chat-local_a')?.depth === 1)
  const proj = m.projP.map(r => r.id.replace(/^chat-local_/, '')).join(',')
  check("this project's chats: needing you, then the most recent (waiting since 1 min before at work since 2), then idle", proj === 's4,s5,s3,s2,s1', proj)
  const projects = m.otherP.map(p => p.name).join(',')
  check("other projects, Crew's first look: by their latest activity (P2's kid 1 min, P3 2 min, P1 50 min, P4 2 h); needing you moves none", projects === 'p2,p3,p1,p4', projects)
  const p2 = m.otherP.find(p => p.name === 'p2')?.rows.map(r => `${r.id.replace(/^op-local_/, '')}:${r.depth}`).join(',')
  check("...within a project: the chat whose kid is newest first, the kid under it, then the other", p2 === 'p2x:1,p2y:2,p2z:1', p2)
  check('...its Open goes to the chat listed first', m.otherP.find(p => p.name === 'p2')?.open?.id === 'local_p2x')
  const focused = m.rowsP.find(r => r.focused)?.id
  // Refreshes while Alpha's kid and Charlie both work: their files rewritten, their last activity changing each time.
  let same = true
  for (let i = 0; i < 5; i++) {
    nestedFile.local_c = { ...nestedFile.local_c, at: now + i, lastAt: now + i * 2 }
    nestedFile.local_a1 = { ...nestedFile.local_a1, at: now + i, lastAt: now + (i % 2 ? 9 : -9) * min }
    sibFile.local_s2 = { ...sibFile.local_s2, lastAt: now + i * min }
    setNested()
    const n = await model()
    if (order(n) !== order(m) || n.projP.map(r => r.id).join() !== m.projP.map(r => r.id).join()) same = false
  }
  check('two chats at work stay put across refreshes (ordered by when their turn began)', same)
  // Charlie starts a new turn: it keeps its place (active chats hold theirs while active).
  nestedFile.local_c = { ...nestedFile.local_c, turnAt: now - min }
  setNested()
  m = await model()
  check('...a new turn moves nothing: Alpha (its kid at work) still above Charlie', order(m) === 'd,main,a,a1,c,b,b1', order(m))
  check('keyboard focus stays on the same chat after it moves', m.rowsP.find(r => r.focused)?.id === focused && focused === 'chat-local_c', `${focused} → ${m.rowsP.find(r => r.focused)?.id}`)
  // The text pane in a terminal: the same order.
  const t = await U.paneModel($, 120, 60, false)
  check('the terminal pane: the same order', order(t) === order(m), `${order(t)} / ${order(m)}`)
  // When each was last called to (what the page folds by): its last turn or message, not its file's last write.
  check("a row's time is when it was last called to (Bravo 2 min ago), not when its file was written", m.rowsP.find(r => r.id === 'chat-local_b')?.chatAt === now - 2 * min, String(m.rowsP.find(r => r.id === 'chat-local_b')?.chatAt))
  // A wake-up inside a nested level: Bravo's kid, quiet 30 hours, is called to.
  nestedFile.local_b1 = { ...nestedFile.local_b1, lastAt: now - 30 * 3600_000 }
  chats.find(x => x.id === 'local_b1').at = now - 30 * 3600_000
  setNested()
  m = await model()
  check('...Bravo\'s kid quiet 30 hours: still under Bravo, its time 30 hours ago (the page folds it)', /b,b1/.test(order(m)) && m.rowsP.find(r => r.id === 'chat-local_b1')?.chatAt === now - 30 * 3600_000, order(m))
  nestedFile.local_b1 = file('local_b1', 'work', now)
  setNested()
  m = await model()
  check('...called to: it joins the top of the chats at work, Bravo with it, the kid under it', order(m) === 'd,main,b,b1,a,a1,c', order(m))
  // More than 6 project chats called to today: every one shows; the 6 cap only on older ones.
  const many = Array.from({ length: 9 }, (_, i) => chat(`local_r${i}`, `Recent ${i}`, '', 0, false))
  const old = Array.from({ length: 8 }, (_, i) => chat(`local_o${i}`, `Old ${i}`, '', 0, false))
  many.forEach((x, i) => (sibFile[x.id] = file(x.id, 'idle', (x.at = now - (i + 1) * 2 * 3600_000))))
  old.forEach((x, i) => (sibFile[x.id] = file(x.id, 'idle', (x.at = now - (i + 2) * 86_400_000))))
  globalThis.__store.set('crew', { ...crewOf(''), siblings: [...siblings, ...many, ...old] })
  setNested()
  m = await model()
  const pj = m.projP.map(r => r.id.replace(/^chat-local_/, ''))
  check('9 project chats called to today: all shown (newest first), then every older one (the fold counts them all)', many.every(x => pj.includes(x.id.slice(6))) && pj.filter(x => /^o/.test(x)).join() === 'o0,o1,o2,o3,o4,o5,o6,o7' && pj.indexOf('r8') < pj.indexOf('o0') && m.projOlder?.n === 8, pj.join())
  // The app's list read for this project's chats: the same rule.
  U.setFolder({ process: { run: async () => ({ exitCode: 1 }) } }, 'C:/work/game')
  const rows = [...Array.from({ length: 9 }, (_, i) => ({ sessionId: `local_lr${i}`, title: `R${i}`, cwd: 'C:\\work\\game', isRunning: false, lastActivityAt: new Date(now - (i + 1) * 2 * 3600_000).toISOString() })), ...Array.from({ length: 8 }, (_, i) => ({ sessionId: `local_lo${i}`, title: `O${i}`, cwd: 'C:\\work\\game', isRunning: false, lastActivityAt: new Date(now - (i + 2) * 86_400_000).toISOString() }))]
  const sib = U.siblingsOf(JSON.stringify(rows), 'local_me', new Set())
  check("...from the app's list too: the 9 of today and all 8 older", sib?.length === 17 && sib.filter(x => /lr/.test(x.id)).length === 9, sib?.map(x => x.id).join())
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
