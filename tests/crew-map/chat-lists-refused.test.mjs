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
  stdin: { contents: "export { paneModel, doAction } from './model'\nexport { nested, others, starters, appList, noteAppList, readHostId } from './web'\nexport { lineOf, listEntries, setFolder, siblingsOf, keepSiblings, listSpan, fromSaved } from './track'\nexport { savedNames, saveNames, readNames, bindNames, parseNames } from './chatnames'\nexport { placeProjects, projState, HOLD_MS } from './places'\nexport { EMPTY } from './empty'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' },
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

  // ── 6. N1: a fresh Crew with the list refused lists this chat's own chats and its project's from the saved file ──
  U.setFolder($, 'C:/work/game')
  U.savedNames.clear()
  const sv = (id, title, parent, cwd, atAgo, o = {}) => U.savedNames.set(id, { title, parent, cwd, seen: now - min, at: now - atAgo, ...o })
  sv('local_k1', 'Fix the docs build', 'local_me', 'C:/work/game', 1 * min)
  sv('local_k2', 'Check the fixtures', 'local_k1', 'C:/work/game/fixtures', 2 * min)
  sv('local_kold', 'Long idle nested chat', 'local_me', 'C:/work/game', 3 * 24 * HOUR)
  sv('local_karch', 'Archived nested chat', 'local_me', 'C:/work/game', 5 * min, { archived: true })
  sv('local_peer', 'Profile the cold start', '', 'C:/work/game', 2 * min)
  sv('local_draft2', 'Draft the release notes', '', 'C:/work/game', 40 * min)
  sv('local_sarch', 'Archived sibling', '', 'C:/work/game', 10 * min, { archived: true })
  sv('local_far', 'Another project', '', 'C:/qa/elsewhere', 1 * min)
  let fr = U.fromSaved('local_me', [], [])
  check('N1: list refused, a fresh Crew: this chat\'s own chats (any depth) from the saved file, archived left out', (fr.chats ?? []).map(c => `${c.id.slice(6)}/${c.depth}`).join() === 'k1/1,k2/2,kold/1', (fr.chats ?? []).map(c => `${c.id}/${c.depth}`).join())
  check('...its project\'s other chats (working and idle), newest first; not archived, not another project\'s, not its own chats', (fr.siblings ?? []).map(c => c.id.slice(6)).join() === 'peer,draft2', (fr.siblings ?? []).map(c => c.id).join())
  check('...titles and last active as saved', fr.chats?.[0]?.title === 'Fix the docs build' && fr.siblings?.[1]?.at === now - 40 * min)
  globalThis.__store.set('crew', { ...globalThis.__store.get('crew'), chats: fr.chats, chatsLive: false, siblings: fr.siblings })
  m = await U.paneModel($, 160, 700, true)
  const pj2 = m.projP.map(r => r.name).join(', ')
  check('...the pane lists them: the same-project chat and the idle sibling under this project', /Profile the cold start/.test(pj2) && /Draft the release notes/.test(pj2) && !/Archived/.test(pj2), pj2)
  fr = U.fromSaved('local_me', fr.chats, fr.siblings)
  check('...read again with nothing new: nothing changes', !fr.chats && !fr.siblings)
  const known = [{ id: 'local_live1', title: 'Known from a live read', name: '', parent: 'local_me', cwd: 'C:/work/game', branch: '', running: true, at: now, depth: 1 }]
  fr = U.fromSaved('local_me', [...known, { ...known[0], id: 'local_karch', title: 'Archived nested chat' }], [])
  check('...chats known from an earlier live read kept, a saved one added, one saved as archived since dropped', (fr.chats ?? []).map(c => c.id.slice(6)).join() === 'live1,k1,k2,kold', (fr.chats ?? []).map(c => c.id).join())
  U.savedNames.clear()
  check('...nothing saved: nothing changes', JSON.stringify(U.fromSaved('local_me', known, [])) === '{}')

  // ── 7. N2, N3: a broken file repairs itself; a missing one gets everything this Crew knows ──
  sv('local_k1', 'Fix the docs build', 'local_me', 'C:/work/game', 1 * min)
  sv('local_peer', 'Profile the cold start', '', 'C:/work/game', 2 * min)
  sv('local_far', 'Another project', '', 'C:/qa/elsewhere', 1 * min)
  files.set(NAMES, '{"v":1,"chats":{"local_k1":{"t":"Fix the')
  vers.set(NAMES, 50)
  await U.saveNames($, [{ id: 'local_new1', title: 'A new chat', parent: '', cwd: 'C:/work/game' }])
  let got = U.parseNames(files.get(NAMES) ?? '')
  check('N2: a file broken on two reads a moment apart: replaced, at its version, with what this Crew knows and the news', vers.get(NAMES) === 51 && got?.size === 4 && got.get('local_new1')?.title === 'A new chat' && got.get('local_far')?.title === 'Another project', `${vers.get(NAMES)} ${[...(got ?? new Map()).keys()]}`)
  // Part written by another Crew, whole by the second read: its file kept, ours merged in (not written over).
  const theirs = JSON.stringify({ v: 1, chats: { local_theirs: { t: 'Their chat', p: '', c: 'C:/qa/t', s: now } } })
  files.set(NAMES, theirs.slice(0, 30))
  vers.set(NAMES, 60)
  const read0 = fs.read
  let firstRead = true
  fs.read = async q => { const t = await read0(q); if (q === NAMES && firstRead) { firstRead = false; files.set(NAMES, theirs); vers.set(NAMES, 61) } return t }
  await U.saveNames($, [{ id: 'local_new2', title: 'Another new chat', parent: '', cwd: 'C:/work/game' }])
  fs.read = read0
  got = U.parseNames(files.get(NAMES) ?? '')
  check('...part written, whole a moment later (another Crew was writing): theirs kept, ours merged', got?.get('local_theirs')?.title === 'Their chat' && got?.get('local_new2')?.title === 'Another new chat' && vers.get(NAMES) === 62, `${vers.get(NAMES)} ${[...(got ?? new Map()).keys()]}`)
  // Broken with nothing new to save: the reads repair it (twice, a moment apart, the same version).
  files.set(NAMES, '{"v":1,"chats":{"local_k1"')
  vers.set(NAMES, 70)
  await U.readNames($)
  check('...nothing to save, read once while broken: left (it may be being written)', files.get(NAMES) === '{"v":1,"chats":{"local_k1"' && vers.get(NAMES) === 70)
  now += 2000
  await U.readNames($)
  got = U.parseNames(files.get(NAMES) ?? '')
  check('...read again 2 s later, still broken at the same version: replaced with what this Crew knows', vers.get(NAMES) === 71 && got?.get('local_peer')?.title === 'Profile the cold start' && got?.size >= 5, `${vers.get(NAMES)} ${got?.size}`)
  // N3: missing: everything known, not only the news.
  files.delete(NAMES)
  vers.delete(NAMES)
  const knownN = U.savedNames.size
  await U.saveNames($, [{ id: 'local_new3', title: 'Third new chat', parent: '', cwd: 'C:/work/game' }])
  got = U.parseNames(files.get(NAMES) ?? '')
  check('N3: the file missing: the next write holds everything this Crew knows, with the news', got?.size === knownN + 1 && got.get('local_far')?.title === 'Another project' && got.get('local_new3')?.title === 'Third new chat' && vers.get(NAMES) === 1, `${got?.size} vs ${knownN + 1}`)
  // N3: deleted while nothing changes: the next list read (the same rows, nothing new) writes it whole again.
  files.delete(NAMES)
  vers.delete(NAMES)
  const knownM = U.savedNames.size
  await U.saveNames($, [{ id: 'local_new3', title: 'Third new chat', parent: '', cwd: 'C:/work/game' }])
  got = U.parseNames(files.get(NAMES) ?? '')
  check('N3: the file deleted and nothing new in the list: the next list read writes it whole again', got?.size === knownM && got.get('local_far')?.title === 'Another project' && got.get('local_new3')?.title === 'Third new chat', `${got?.size} vs ${knownM}`)
  const before3 = files.get(NAMES)
  const v3 = vers.get(NAMES)
  await U.saveNames($, [{ id: 'local_new3', title: 'Third new chat', parent: '', cwd: 'C:/work/game' }])
  check('...with the file there and nothing new: not written again', files.get(NAMES) === before3 && vers.get(NAMES) === v3)
  // Archived in the app's list: saved as such, and the last active time saved with it.
  await U.saveNames($, U.listEntries(JSON.stringify([{ sessionId: 'local_peer', title: 'Profile the cold start', cwd: 'C:\\work\\game', isArchived: true, lastActivityAt: new Date(now - 30_000).toISOString() }])))
  got = U.parseNames(files.get(NAMES) ?? '')
  check('a chat archived in the list: saved as archived (with when it was last active), so a Crew that can\'t read the list leaves it out', got?.get('local_peer')?.archived === true && got.get('local_peer').at === now - 30_000 && !(U.fromSaved('local_me', [], []).siblings ?? []).some(x => x.id === 'local_peer'), JSON.stringify(got?.get('local_peer')))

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
