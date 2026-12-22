// Other projects keep their place: a project takes one when Crew first sees it active and keeps it while a chat of
// it is at work (new turns, needing you, working to waiting move nothing); a new one joins at the end. None at work
// for a minute: "Finished", below the active ones, for 10 minutes after its last chat went quiet, unless it comes
// back (then at the end). Its colour holds while listed. Played over 17 pretend minutes. Pretend data only.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'project-places-unit.mjs')
await build({
  stdin: { contents: "export { paneModel } from './model'\nexport { nested, others } from './web'\nexport { holdPlaces, placer, subTimes } from './places'\nexport { EMPTY } from './empty'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' },
  outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning',
})
const load = tag => import(`file://${out.replace(/\\/g, '/')}?${tag}`)
const U = await load('main')
const T0 = Date.parse('2031-03-01T12:00:00Z')
let T = T0
Date.now = () => T
const s = 1000
const min = 60_000
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }

// ── The place keeper on its own ──
{
  const p = U.placer()
  const at = (items, now, top) => [...U.holdPlaces(p, items, now, top)].sort((a, b) => a[1] - b[1]).map(x => x[0]).join(',')
  check("first look, at the end: the most recent first", at([{ id: 'a', seen: 0, t: 5 }, { id: 'b', seen: 0, t: 9 }], 0, false) === 'b,a')
  check('...a new one joins at the end, a newer turn of the first moves nothing', at([{ id: 'a', seen: 1000, t: 99 }, { id: 'b', seen: 1000, t: 9 }, { id: 'c', seen: 1000, t: 1 }], 1000, false) === 'b,a,c')
  check('...idle 59 s keeps its place; 60 s gives it up', at([{ id: 'a', seen: 1000, t: 99 }, { id: 'b', seen: 60_000, t: 9 }, { id: 'c', seen: 60_000, t: 1 }], 60_999, false) === 'b,a,c' && at([{ id: 'b', seen: 61_000, t: 9 }, { id: 'c', seen: 61_000, t: 1 }], 61_000, false) === 'b,c')
  const q = U.placer()
  const top = (items, now) => [...U.holdPlaces(q, items, now, true)].sort((a, b) => a[1] - b[1]).map(x => x[0]).join(',')
  check('at the top: first look the most recent first, a new one above them all', top([{ id: 'a', seen: 0, t: 5 }, { id: 'b', seen: 0, t: 9 }], 0) === 'b,a' && top([{ id: 'a', seen: 1, t: 5 }, { id: 'b', seen: 1, t: 9 }, { id: 'c', seen: 1, t: 1 }], 1) === 'c,b,a')
  check('a chat as recent as the newest under it (first look)', U.subTimes([{ id: 'p', t: 1 }, { id: 'k', parent: 'p', t: 7 }, { id: 'g', parent: 'k', t: 9 }]).get('p') === 9)
}

// ── Four projects, a chat each (two in A), played in 5-second steps ──
const row = (state, extra = {}) => ({ id: 'main', name: 'Claude', state, kind: state === 'you' ? 'you' : state === 'idle' ? 'idle' : 'msg', status: state, object: '', time: '', total: 0, done: 0, progress: 'busy', ...(state === 'you' ? { ask: 'Allow it?' } : {}), ...extra })
// (A chat's file as it writes it: at work, when its turn began; idle, when it was last active. Rewritten each minute.)
const chats = new Map()
const setChat = (id, root, state, at, extra = {}) => chats.set(id, { root, state, at, extra })
const sync = (V = U) => {
  V.others.clear()
  for (const [id, c] of chats) V.others.set(id, { file: { id, journal: `${id}-j`, root: c.root, cwd: c.root, title: id.slice(6), total: 0, done: 0, doing: '', at: T, card: { cost: 0, tokens: 0, rows: [row(c.state)] }, ...(c.state === 'idle' ? { lastAt: c.at } : { turnAt: c.at, lastAt: c.at }), ...c.extra }, m: T })
}
const main = { id: 'main', name: 'Claude', state: 'idle', kind: 'idle', since: T0, doing: '', calls: 0, thoughts: [], actions: [], recent: [], todosDone: 0, todosTotal: 0, hue: 0, goal: '', startedAt: T0 }
const setCrew = (focus = '') => globalThis.__store.set('crew', { ...U.EMPTY, agents: [main], chats: [], chatsLive: true, siblings: [], pane: { tab: 'claude', focus } })
const $ = { session: { cwd: async () => 'C:/work/game' }, state: { get: async () => ({ value: [] }) }, store: { get: async () => undefined, set: async () => {} }, env: { get: async () => undefined } }
const look = async (V = U) => { sync(V); return V.paneModel($, 160, 700, true) }
const label = m => m.otherP.map(p => `${p.name}${p.finishedAt ? '✓' : ''}`).join(',')
setCrew()
// A: two chats, one at work since 2 min, one waiting; B waiting since 1 min; C working since 10 min; D needs you (30 min).
setChat('local_a1', 'C:/qa/qa-a', 'work', T - 2 * min)
setChat('local_a2', 'C:/qa/qa-a', 'wait', T - 6 * min)
setChat('local_b', 'C:/qa/qa-b', 'wait', T - 1 * min)
setChat('local_c', 'C:/qa/qa-c', 'work', T - 10 * min)
setChat('local_d', 'C:/qa/qa-d', 'you', T - 30 * min)
try {
  let m = await look()
  check("Crew's first look: by latest activity (B 1 min, A 2 min, C 10 min, D 30 min); needing you not pinned", label(m) === 'qa-b,qa-a,qa-c,qa-d', label(m))
  const hues = Object.fromEntries(m.otherP.map(p => [p.name, p.hue]))
  // The timeline: at each second mark (from the start), what happens.
  const events = {
    20: () => setChat('local_a1', 'C:/qa/qa-a', 'work', T), // A: a new turn
    30: () => (setChat('local_d', 'C:/qa/qa-d', 'work', T - 30 * min), setChat('local_b', 'C:/qa/qa-b', 'work', T - 1 * min)), // D answered; B wait → work
    40: () => setChat('local_c', 'C:/qa/qa-c', 'you', T - 10 * min), // C needs you
    55: () => setChat('local_c', 'C:/qa/qa-c', 'work', T - 10 * min), // ...answered
    60: () => (setChat('local_a1', 'C:/qa/qa-a', 'idle', T), setChat('local_a2', 'C:/qa/qa-a', 'idle', T)), // A: a 10 s pause
    70: () => setChat('local_a1', 'C:/qa/qa-a', 'work', T),
    90: () => setChat('local_b', 'C:/qa/qa-b', 'idle', T), // B: a 90 s gap
    180: () => setChat('local_b', 'C:/qa/qa-b', 'work', T),
    200: () => setChat('local_c', 'C:/qa/qa-c', 'idle', T), // C: back after 3 min
    300: () => setChat('local_e', 'C:/qa/qa-e', 'work', T), // E: new
    380: () => setChat('local_c', 'C:/qa/qa-c', 'work', T),
    400: () => setChat('local_d', 'C:/qa/qa-d', 'idle', T), // D: done for good
  }
  const seen = [[0, label(m)]]
  let huesHeld = true
  let countsOk = true
  let finishedLabel = ''
  for (let t = 5; t <= 1020; t += 5) {
    T = T0 + t * s
    events[t]?.()
    m = await look()
    if (label(m) !== seen[seen.length - 1][1]) seen.push([t, label(m)])
    for (const p of m.otherP) if (hues[p.name] !== undefined && hues[p.name] !== p.hue) huesHeld = false
    for (const p of m.otherP) hues[p.name] ??= p.hue
    if (m.otherP.some(p => p.finishedAt && (p.work || p.you))) countsOk = false
    if (t === 600) finishedLabel = JSON.stringify(m.otherP.find(p => p.name === 'qa-d'))
  }
  const changes = seen.slice(1).map(([t, l]) => `${t}s ${l}`).join(' | ')
  check('the order changed only at: B finished (150 s), B back at the end (180), C finished (260), E new (300), C back (380), D finished (460), D gone (1000)', changes === '150s qa-a,qa-c,qa-d,qa-b✓ | 180s qa-a,qa-c,qa-d,qa-b | 260s qa-a,qa-d,qa-b,qa-c✓ | 300s qa-a,qa-d,qa-b,qa-e,qa-c✓ | 380s qa-a,qa-d,qa-b,qa-e,qa-c | 460s qa-a,qa-b,qa-e,qa-c,qa-d✓ | 1000s qa-a,qa-b,qa-e,qa-c', changes)
  check('...so a new turn, needing you, waiting ↔ working and a 10 s pause moved nothing', !seen.some(([t]) => t > 0 && t < 150))
  check("each project's colour held while listed", huesHeld)
  check('a finished project counts nothing as at work or needing you', countsOk)
  check('...D finished at 7m40s: listed with when its last chat went quiet', JSON.parse(finishedLabel || '{}').finishedAt === T0 + 400 * s, finishedLabel.slice(0, 160))
  // Finished, its chats as idle lines: B again, quiet for 2 min, its file still there.
  T = T0 + 1100 * s
  setChat('local_b', 'C:/qa/qa-b', 'idle', T - 2 * min)
  m = await look()
  const b = m.otherP.find(p => p.name === 'qa-b')
  check('finished: its chat as an idle line, with when it was last active', !!b?.finishedAt && b.rows.length === 1 && b.rows[0].state === 'idle' && b.rows[0].ago === '2m', JSON.stringify(b?.rows?.[0] ?? null).slice(0, 200))
  // Its file gone (the app closed after it finished): still listed, and its Details still read.
  chats.delete('local_b')
  setCrew('op-local_b')
  m = await look()
  const det = JSON.stringify(m).match(/a chat in [^"]{0,20}/)?.[0] ?? ''
  check('...its file gone after it finished: still Finished, its Details from what was read', !!m.otherP.find(p => p.name === 'qa-b')?.finishedAt && det === 'a chat in qa-b', det)
  setCrew()
  // A chat whose file stopped while at work (its app closed mid-turn): no "Finished" for that; its project leaves.
  T += 5 * s
  chats.delete('local_e')
  m = await look()
  T += 61 * s
  m = await look()
  check('a chat gone mid-turn (its app closed): its project leaves, not called Finished', !m.otherP.some(p => p.name === 'qa-e'), label(m))
  // A Crew opened just after: F quiet 3 min (Finished, 3m), G 12 min (not listed), H 30 s (still in its place).
  for (const id of [...chats.keys()]) chats.delete(id)
  setChat('local_f', 'C:/qa/qa-f', 'idle', T - 3 * min)
  setChat('local_g', 'C:/qa/qa-g', 'idle', T - 12 * min)
  setChat('local_h', 'C:/qa/qa-h', 'idle', T - 30 * s)
  setChat('local_i', 'C:/qa/qa-i', 'work', T - 5 * min)
  const V = await load('fresh')
  m = await look(V)
  check('a Crew opened just after: by latest activity H (30 s ago, in a pause: held) and I (turn 5 min), then F Finished; G (12 min) not listed', label(m) === 'qa-h,qa-i,qa-f✓', label(m))
  T += 31 * s
  m = await look(V)
  check('...H quiet a minute: Finished too, newest finished first', label(m) === 'qa-i,qa-h✓,qa-f✓', label(m))
  // ── This project's own chats: at work they hold their place, needing you on top, one called joins at the top ──
  const W = await load('own')
  const sib = new Map()
  const setSib = (id, state, at) => sib.set(id, { state, at })
  const ownLook = async () => {
    W.nested.clear()
    for (const [id, c] of sib) W.nested.set(id, { file: { id, journal: `${id}-j`, total: 0, done: 0, doing: '', at: T, card: { cost: 0, tokens: 0, rows: [row(c.state)] }, ...(c.state === 'idle' ? { lastAt: c.at } : { turnAt: c.at, lastAt: c.at }) }, fileM: T, sibling: true, chunkM: new Map(), chunkLines: new Map(), lines: [] })
    globalThis.__store.set('crew', { ...W.EMPTY, agents: [main], chats: [], chatsLive: true, siblings: [...sib].map(([id, c]) => ({ id, title: id.slice(6), name: '', parent: '', cwd: 'C:/work/game', branch: '', running: c.state !== 'idle', at: c.at, depth: 0 })), pane: { tab: 'claude', focus: '' } })
    W.others.clear()
    const mm = await W.paneModel($, 160, 700, true)
    return mm.projP.map(r => r.id.replace(/^chat-local_/, '')).join(',')
  }
  setSib('local_s1', 'work', T - 9 * min)
  setSib('local_s2', 'work', T - 5 * min)
  setSib('local_s3', 'wait', T - 1 * min)
  setSib('local_s9', 'idle', T - 20 * min)
  check("this project's chats, first look: at work by latest activity, then the idle", (await ownLook()) === 's3,s2,s1,s9')
  T += 5 * s
  setSib('local_s1', 'work', T)
  setSib('local_s3', 'work', T - 1 * min - 5 * s)
  check('...a new turn (s1), waiting → working (s3): no move', (await ownLook()) === 's3,s2,s1,s9')
  T += 5 * s
  setSib('local_s1', 'you', T)
  check('...needing you: on top while it does', (await ownLook()) === 's1,s3,s2,s9')
  T += 5 * s
  setSib('local_s1', 'work', T)
  check('...answered: back in its place', (await ownLook()) === 's3,s2,s1,s9')
  T += 5 * s
  setSib('local_s2', 'idle', T)
  T += 10 * s
  check('...idle 10 s (a pause): still in its place', (await ownLook()) === 's3,s2,s1,s9')
  setSib('local_s2', 'work', T)
  setSib('local_s9', 'work', T)
  check('...back at work; and one called (s9) joins at the top of the chats at work', (await ownLook()) === 's9,s3,s2,s1')
  setSib('local_s3', 'idle', T)
  T += 61 * s
  check('...idle a minute: below the ones at work, by when last active', (await ownLook()) === 's9,s2,s1,s3')
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
