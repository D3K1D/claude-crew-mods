// Chat lists when the app's list can't be read (it would need an approval), past its newest 40, and in pauses:
// what any Crew learns from the list is saved for the others (one shared file, safe with several writing at once),
// so names and grouping hold; this project's chats past the 40 stay; a lead between turns keeps its place in its
// project for a minute; the older fold counts every older chat. Pretend chats only.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'lists-refused-unit.mjs')
await build({
  stdin: { contents: "export { paneModel, doAction } from './model'\nexport { nested, others, starters, appList, noteAppList, readHostId } from './web'\nexport { lineOf, listEntries, setFolder, siblingsOf, keepSiblings, listSpan } from './track'\nexport { savedNames, saveNames, readNames, bindNames, parseNames } from './chatnames'\nexport { placeProjects, projState, HOLD_MS } from './places'\nexport { EMPTY } from './empty'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' },
  outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning',
})
const U = await import(`file://${out.replace(/\\/g, '/')}`)
let now = Date.parse('2031-04-01T12:00:00Z')
Date.now = () => now
const min = 60_000
const HOUR = 60 * min
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }

// ── A pretend disk, its writes at a version (as $.fs: ifVersion 0 only while absent) ──
const files = new Map()
const vers = new Map()
let writes = 0
const fs = {
  stat: async p => (files.has(p) ? { version: vers.get(p), mtimeMs: now } : Promise.reject(new Error('ENOENT'))),
  read: async p => (files.has(p) ? files.get(p) : Promise.reject(new Error('ENOENT'))),
  write: async (p, text, o) => {
    await new Promise(r => setImmediate(r))
    const v = files.has(p) ? vers.get(p) : 0
    if (o && 'ifVersion' in o && o.ifVersion !== v) return { isSet: false, version: v }
    files.set(p, text)
    vers.set(p, v + 1)
    writes++
    return { isSet: true, version: v + 1 }
  },
}
const HOME = 'C:/qa-home'
const NAMES = `${HOME}/.claude/crew-map/chat-names.json`
const row = (state, extra = {}) => ({ id: 'main', name: 'Claude', state, kind: state === 'idle' ? 'idle' : 'msg', status: state, object: '', time: '', total: 0, done: 0, progress: 'busy', ...extra })
const fileOf = (id, root, state, extra = {}) => ({ id, journal: `${id}-j`, total: 0, done: 0, doing: '', at: now, root, cwd: root, goal: 'Carry on.', card: { cost: 0, tokens: 0, rows: [row(state)] }, ...(state === 'idle' ? { lastAt: now - 9 * min } : { turnAt: now - 5 * min, lastAt: now }), ...extra })
const env = { CLAUDE_CODE_HOST_SESSION_ID: 'local_me' }
const $ = {
  session: { cwd: async () => 'C:/work/game' },
  state: { get: async () => ({ value: [] }) },
  store: { get: async () => undefined, set: async () => {} },
  env: { get: async n => env[n] },
  process: { run: async () => ({ exitCode: 1, stdout: '', stderr: '' }) },
  fs,
}
const viewAs = async (id, folder, extra = {}) => {
  env.CLAUDE_CODE_HOST_SESSION_ID = id
  await U.readHostId($)
  U.setFolder($, folder)
  await new Promise(r => setTimeout(r, 5))
  globalThis.__store.set('crew', { ...U.EMPTY, agents: [{ id: 'main', name: 'Claude', state: 'idle', kind: 'idle', since: now, doing: '', calls: 0, thoughts: [], actions: [], recent: [], todosDone: 0, todosTotal: 0, hue: 0, goal: '', startedAt: now }], chats: [], chatsLive: true, siblings: [], pane: { tab: 'claude', focus: '' }, ...extra })
}
const live = (id, root, state, extra) => U.others.set(id, { file: fileOf(id, root, state, extra), m: now })
const projects = m => m.otherP.map(p => `${p.name}: ${p.rows.map(r => `${r.id.replace(/^op-local_/, '')}/${r.depth}/${r.name}`).join(', ')}`).join(' | ')
const R = 'C:/qa/render-suite'
// The app's list as one Crew read it (the others can't).
const list = [
  { sessionId: 'local_r0', title: 'Render pipeline', cwd: 'C:\\qa\\render-suite' },
  { sessionId: 'local_rk1', title: 'Cache the frames', cwd: 'C:\\qa\\render-suite\\render-cache', startedBy: 'local_r0' },
  { sessionId: 'local_rg', title: 'Grandkid export', cwd: 'D:\\tmp-export', startedBy: 'local_rk1' },
  { sessionId: 'local_rk2', title: 'Elsewhere kid', cwd: 'E:\\elsewhere', startedBy: 'local_r0' },
  { sessionId: 'local_un', title: 'Unrelated cache chat', cwd: 'C:\\qa\\render-suite\\render-cache' },
  { sessionId: 'local_lone', title: 'No-Crew starter', cwd: 'C:\\qa\\plain-starter' },
  { sessionId: 'local_lk', title: 'Kid of a no-Crew chat', cwd: 'F:\\kid-folder', startedBy: 'local_lone' },
]
try {
  U.bindNames(HOME)
  // ── 1. One Crew reads the list and saves what it learned; another reads the file ──
  await U.saveNames($, U.listEntries(JSON.stringify(list)))
  const saved = U.parseNames(files.get(NAMES) ?? '')
  check('a Crew that read the list saves each chat\'s title, who started it and its folder, in one shared file', saved?.size === 7 && saved.get('local_rk1')?.title === 'Cache the frames' && saved.get('local_rk1')?.parent === 'local_r0' && saved.get('local_rk1')?.cwd === 'C:/qa/render-suite/render-cache', JSON.stringify([...(saved ?? [])].slice(0, 2)))
  const w0 = writes
  await U.saveNames($, U.listEntries(JSON.stringify(list)))
  check('...nothing new: not written again', writes === w0)
  // Two Crews at once, each with what its own read said: both kept (a write that missed reads again and merges).
  U.savedNames.clear()
  await Promise.all([
    U.saveNames($, [{ id: 'local_two1', title: 'From Crew one', parent: '', cwd: 'C:/qa/one' }]),
    U.saveNames($, [{ id: 'local_two2', title: 'From Crew two', parent: '', cwd: 'C:/qa/two' }]),
  ])
  const both = U.parseNames(files.get(NAMES) ?? '')
  check('two Crews writing at once: neither loses the other\'s (nor what was there)', both?.get('local_two1')?.title === 'From Crew one' && both?.get('local_two2')?.title === 'From Crew two' && both?.get('local_rg')?.title === 'Grandkid export', [...(both?.keys() ?? [])].join())
  // A file part written (another Crew writing it now): not read, what was known stays.
  U.savedNames.clear()
  const whole = files.get(NAMES)
  files.set(NAMES, whole.slice(0, 40))
  vers.set(NAMES, vers.get(NAMES) + 1)
  check('a file part written: not read (what was known stays)', (await U.readNames($)) === false && U.savedNames.size === 0)
  files.set(NAMES, whole)
  vers.set(NAMES, vers.get(NAMES) + 1)
  check('...whole again: read', (await U.readNames($)) === true && U.savedNames.get('local_lk')?.parent === 'local_lone')

  // ── 2. The list refused (this Crew never read it): names and grouping from what was saved ──
  U.appList.clear()
  await viewAs('local_me', 'C:/work/game', { chatsLive: false })
  live('local_r0', R, 'work')
  live('local_rk1', `${R}/render-cache`, 'work')
  live('local_rg', 'D:/tmp-export', 'work')
  live('local_rk2', 'E:/elsewhere', 'work')
  live('local_un', `${R}/render-cache`, 'work')
  live('local_lk', 'F:/kid-folder', 'work')
  let m = await U.paneModel($, 160, 700, true)
  let ps = projects(m)
  check('list refused: the starter\'s project holds its kids (subfolder, another folder) and grandkid, named by their titles', /render-suite: r0\/1\/Render pipeline, rk1\/2\/Cache the frames, rg\/3\/Grandkid export, rk2\/2\/Elsewhere kid/.test(ps) || /render-suite: r0\/1\/Render pipeline, rk2\/2\/Elsewhere kid, rk1\/2\/Cache the frames, rg\/3\/Grandkid export/.test(ps), ps)
  check('...the unrelated chat in that subfolder: a project of its own, not joined by the kid', /render-cache: un\/1\/Unrelated cache chat/.test(ps) && !/render-cache: [^|]*rk1/.test(ps), ps)
  check('...no folder names for titles', !/tmp-export|elsewhere\/|\/1\/plugins/.test(m.otherP.flatMap(p => p.rows.map(r => r.name)).join()), ps)
  check('a starter with no file of its own (no Crew in it): its kid in the starter\'s folder\'s project', /plain-starter: lk\/1\/Kid of a no-Crew chat/.test(ps), ps)
  // The live list, when read, comes first.
  U.noteAppList([{ id: 'local_rk2', title: 'Renamed in the app', parent: 'local_r0', branch: '', cwd: 'E:/elsewhere' }])
  m = await U.paneModel($, 160, 700, true)
  check('...the list read live again: its title first', /rk2\/2\/Renamed in the app/.test(projects(m)), projects(m))
  U.appList.clear()
  U.others.clear()

  // ── 3. More than 40 chats: past the newest 40 of the app's list ──
  U.setFolder($, 'C:/work/game')
  const at = ago => new Date(now - ago).toISOString()
  const others40 = Array.from({ length: 40 }, (_, i) => ({ sessionId: `local_o${i}`, title: `Other ${i}`, cwd: 'C:\\qa\\busy', lastActivityAt: at((i + 1) * 30_000) }))
  const read40 = JSON.stringify(others40)
  const span = U.listSpan(read40)
  check('the newest 40: full, its oldest row 20 minutes ago', span.rows === 40 && span.oldestAt === now - 40 * 30_000)
  const prev = [
    { id: 'local_draft', title: 'Draft the release notes', name: '', parent: '', cwd: 'C:/work/game', branch: '', running: false, at: now - 40 * min, depth: 1 },
    { id: 'local_long', title: 'Long render', name: '', parent: '', cwd: 'C:/work/game', branch: '', running: true, at: now - 120 * min, depth: 1 },
    { id: 'local_arch', title: 'Archived since', name: '', parent: '', cwd: 'C:/work/game', branch: '', running: false, at: now - 5 * min, depth: 1 },
  ]
  const read = U.siblingsOf(read40, 'local_me', new Set())
  let sibs = U.keepSiblings(prev, read, span.rows, 40, span.oldestAt, new Set(['local_me']))
  check('a full list stops short of this project\'s chats: those last active before its oldest row stay', sibs.map(x => x.id).join() === 'local_draft,local_long', sibs.map(x => x.id).join())
  check('...one last active since that is missing was archived or deleted: it goes', !sibs.some(x => x.id === 'local_arch'))
  check('...a list not full is the whole list: what it leaves out goes', U.keepSiblings(prev, [], 12, 40, now - 2 * HOUR, new Set()).length === 0)
  // The model: the idle one listed, the long-running one at work from its own file, named.
  globalThis.__store.set('crew', { ...globalThis.__store.get('crew'), chatsLive: true, siblings: sibs })
  U.nested.set('local_long', { fileM: 1, chunkM: new Map(), chunkLines: new Map(), lines: [], file: fileOf('local_long', 'C:/work/game', 'work', { turnAt: now - 120 * min }) })
  m = await U.paneModel($, 160, 700, true)
  const pj = m.projP.map(r => `${r.name}:${r.state}`).join(', ')
  check("this project's list: the chat at work past the 40 keeps its name, and the idle one of 40 minutes ago stays", /Long render:work/.test(pj) && /Draft the release notes:idle/.test(pj), pj)
  U.nested.clear()
  // An active chat of another project past the 40: named from what was saved.
  U.savedNames.set('local_longrun', { title: 'Long-running export', parent: '', cwd: 'C:/qa/longrun', seen: now })
  U.noteAppList(U.listEntries(read40))
  live('local_longrun', 'C:/qa/longrun', 'work', { turnAt: now - 120 * min })
  m = await U.paneModel($, 160, 700, true)
  check('an active chat past the newest 40: its saved title, not its folder', /longrun: longrun\/1\/Long-running export/.test(projects(m)), projects(m))
  U.others.clear()

  // ── 4. The older fold: every older chat counted; the newest 30 drawn, 30 more each Load older ──
  const old = Array.from({ length: 45 }, (_, i) => ({ id: `local_old${i}`, title: `Old ${i}`, name: '', parent: '', cwd: 'C:/work/game', branch: '', running: false, at: now - (2 + i) * 24 * HOUR, depth: 1 }))
  globalThis.__store.set('crew', { ...globalThis.__store.get('crew'), siblings: old })
  m = await U.paneModel($, 160, 700, true)
  check('45 older chats: the fold counts 45, the newest 30 come', m.projOlder?.n === 45 && m.projP.length === 30 && m.projP[0].name === 'Old 0' && m.projOlder.more.k === 'olderMore', `${m.projOlder?.n} ${m.projP.length}`)
  await U.doAction($, { k: 'olderMore' })
  m = await U.paneModel($, 160, 700, true)
  check('...Load older: all 45, nothing more to load', m.projP.length === 45 && m.projOlder.more.k === 'none', `${m.projP.length}`)

  // ── 5. A lead between turns keeps its place in its project for a minute ──
  const st = U.projState()
  const chat = (id, active, quietAt) => ({ id, active, quietAt, f: {} })
  const place = cs => U.placeProjects(st, [{ key: 'alpha', root: 'C:/qa/alpha', chats: cs, t: now }], now, () => 0, 4)
  place([chat('a1', true, now), chat('a2', true, now)])
  now += 20_000
  let pr = place([chat('a1', false, now - 1000), chat('a2', true, now)])
  check('a lead idle between turns: still in its project (and its kid stays under it)', pr[0]?.chats.map(c => c.id).join() === 'a1,a2', pr[0]?.chats.map(c => c.id).join())
  now += U.HOLD_MS
  pr = place([chat('a1', false, now - U.HOLD_MS - 1000), chat('a2', true, now)])
  check('...idle over a minute: it leaves (its project stays, at work)', pr[0]?.chats.map(c => c.id).join() === 'a2' && pr[0].finishedAt === undefined, pr[0]?.chats.map(c => c.id).join())
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
