// Other projects: a chat belongs to the project of its topmost starter (who started whom: the app's list, else the
// kids lists in chats' files), so a nested chat started in a subfolder or another folder is never a project of its
// own; a chat nobody started is its folder's. Seen from the nested chat itself, its starter's project lists with its
// own chats. Titles come from the app's list (which leaves out the chat reading it). Pretend data only.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'lineage-unit.mjs')
await build({
  stdin: { contents: "export { paneModel } from './model'\nexport { nested, others, starters, appList, noteAppList, readHostId, readOthers, openJournal } from './web'\nexport { lineOf, listEntries, setFolder } from './track'\nexport { EMPTY } from './empty'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' },
  outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning',
})
const U = await import(`file://${out.replace(/\\/g, '/')}`)
const now = Date.parse('2031-04-01T12:00:00Z')
Date.now = () => now
const min = 60_000
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }

// ── The line of starters ──
const par = { c: 'b', b: 'a', x: 'y', y: 'x', m: 'gone' }
const pf = id => par[id] ?? ''
check('a line: itself, who started it, up to the topmost', U.lineOf('c', pf).join() === 'c,b,a')
check('...a loop ends it (each once), at the same chat from either end (the lowest id)', U.lineOf('x', pf).join() === 'x' && U.lineOf('y', pf).join() === 'y,x')
check('...a missing parent ends it after naming it', U.lineOf('m', pf).join() === 'm,gone')
const listText = JSON.stringify([{ sessionId: 'local_p', title: 'Parent chat', cwd: 'C:\\a', startedBy: '' }, { sessionId: 'local_k', name: 'kid', startedBy: 'local_p', branch: 'b1' }, { sessionId: 'local_n', title: 'Nested', nestedUnder: 'local_p' }])
const ents = U.listEntries(listText)
check("the app's list read for titles and starters (startedBy, else nestedUnder; a name when there's no title)", JSON.stringify(ents) === JSON.stringify([{ id: 'local_p', title: 'Parent chat', parent: '', branch: '', cwd: 'C:/a', at: 0, archived: false }, { id: 'local_k', title: 'kid', parent: 'local_p', branch: 'b1', cwd: '', at: 0, archived: false }, { id: 'local_n', title: 'Nested', parent: 'local_p', branch: '', cwd: '', at: 0, archived: false }]), JSON.stringify(ents))

// ── The crew, as the website sees it ──
const row = (state, extra = {}) => ({ id: 'main', name: 'Claude', state, kind: state === 'idle' ? 'idle' : 'msg', status: state, object: '', time: '', total: 0, done: 0, progress: 'busy', ...extra })
const fileOf = (id, root, state, extra = {}) => ({ id, journal: `${id}-j`, total: 0, done: 0, doing: '', at: now, root, cwd: root, goal: 'The usage limit has reset. Carry on.', card: { cost: 0, tokens: 0, rows: [row(state)] }, ...(state === 'idle' ? { lastAt: now - 9 * min } : { turnAt: now - 5 * min, lastAt: now }), ...extra })
const env = { CLAUDE_CODE_HOST_SESSION_ID: 'local_me' }
const $ = {
  session: { cwd: async () => 'C:/work/game' },
  state: { get: async () => ({ value: [] }) },
  store: { get: async () => undefined, set: async () => {} },
  env: { get: async n => env[n] },
  process: { run: async () => ({ exitCode: 1, stdout: '', stderr: '' }) },
}
const viewAs = async (id, folder, chats = [], siblings = []) => {
  env.CLAUDE_CODE_HOST_SESSION_ID = id
  await U.readHostId($)
  U.setFolder($, folder)
  await new Promise(r => setTimeout(r, 5))
  globalThis.__store.set('crew', { ...U.EMPTY, agents: [{ id: 'main', name: 'Claude', state: 'idle', kind: 'idle', since: now, doing: '', calls: 0, thoughts: [], actions: [], recent: [], todosDone: 0, todosTotal: 0, hue: 0, goal: '', startedAt: now }], chats, chatsLive: true, siblings, pane: { tab: 'claude', focus: '' } })
}
const live = (id, root, state, extra) => U.others.set(id, { file: fileOf(id, root, state, extra), m: now })
const projects = m => m.otherP.map(p => `${p.name}: ${p.rows.map(r => `${r.id.replace(/^op-local_/, '')}/${r.depth}/${r.name}`).join(', ')}`).join(' | ')
const RS = 'C:/Users/qa/Resolve Suite'
// The app's list as this chat reads it: the shingle family, and never this chat's own row.
const list = [
  { sessionId: 'local_a7', title: 'Resolve state table', cwd: 'C:\\Users\\qa\\Resolve Suite' },
  { sessionId: 'local_51', title: 'Shingle photos', cwd: 'C:\\Users\\qa\\Resolve Suite\\roof-guide', startedBy: 'local_a7' },
  { sessionId: 'local_gk', title: 'Grandchild', cwd: 'D:\\deep', startedBy: 'local_51' },
  { sessionId: 'local_s2', title: 'Alpha work', cwd: 'C:\\qa\\alpha' },
  { sessionId: 'local_far', title: 'Far kid', cwd: 'D:\\elsewhere\\x', startedBy: 'local_s2' },
  { sessionId: 'local_tools', title: 'Tools chat', cwd: 'C:\\Users\\qa\\Resolve Suite\\tools' },
  { sessionId: 'local_cx', title: 'Loop X', cwd: 'C:\\qa\\x1', startedBy: 'local_cy' },
  { sessionId: 'local_cy', title: 'Loop Y', cwd: 'C:\\qa\\y1', startedBy: 'local_cx' },
  { sessionId: 'local_orph', title: 'Orphan', cwd: 'C:\\qa\\orph', startedBy: 'local_gone' },
  { sessionId: 'local_n1', title: 'My nested elsewhere', cwd: 'E:\\n1', startedBy: 'local_me' },
]
try {
  await viewAs('local_me', 'C:/work/game', [{ id: 'local_n1', title: 'My nested elsewhere', name: '', parent: 'local_me', cwd: 'E:/n1', branch: '', running: true, at: now, depth: 1 }])
  U.noteAppList(U.listEntries(JSON.stringify(list)))
  // 1. The shingle case: the parent idle (its file live), the child in a subfolder at work.
  live('local_a7', RS, 'idle')
  live('local_51', `${RS}/roof-guide`, 'work')
  let m = await U.paneModel($, 160, 700, true)
  check('a nested chat started in a subfolder: in its starter\'s project, named after it (parent idle: only the child shows)', projects(m) === 'Resolve Suite: 51/1/Shingle photos', projects(m))
  check('...its title from the app\'s list, not what it was last asked or its folder', !/usage limit|roof-guide/.test(projects(m)))
  // The parent's file no longer live (a closed chat): still its project, from the starters read.
  U.others.delete('local_a7')
  U.starters.set('local_a7', { file: { ...fileOf('local_a7', RS, 'idle'), at: now - 3 * 3600_000 }, m: 1 })
  m = await U.paneModel($, 160, 700, true)
  check('...the parent closed (its file old): still in its project', projects(m) === 'Resolve Suite: 51/1/Shingle photos', projects(m))
  // The parent waiting: the child under it.
  U.starters.delete('local_a7')
  live('local_a7', RS, 'wait')
  m = await U.paneModel($, 160, 700, true)
  check('...the parent waiting: one project, the child one step in under it', projects(m) === 'Resolve Suite: a7/1/Resolve state table, 51/2/Shingle photos', projects(m))
  // 2. A grandchild in another drive, a child in an unrelated folder, an unrelated chat in a subfolder.
  live('local_gk', 'D:/deep', 'work')
  live('local_s2', 'C:/qa/alpha', 'idle')
  live('local_far', 'D:/elsewhere/x', 'work')
  live('local_tools', `${RS}/tools`, 'work')
  m = await U.paneModel($, 160, 700, true)
  const ps = projects(m)
  check('a grandchild in another drive: in its topmost starter\'s project, under its parent', /Resolve Suite: a7\/1\/[^,]+, 51\/2\/[^,]+, gk\/3\/Grandchild/.test(ps), ps)
  check('a child in an unrelated folder: in its starter\'s project (the starter idle)', /alpha: far\/1\/Far kid/.test(ps), ps)
  check('a chat nobody started, in a subfolder: a project of its own, as in the sidebar', /tools: tools\/1\/Tools chat/.test(ps), ps)
  check('...and no project named after a nested chat\'s folder', !/roof-guide|deep|elsewhere|x:/.test(m.otherP.map(p => p.name).join()), m.otherP.map(p => p.name).join())
  // 3. A loop of starters, and a missing starter.
  live('local_cx', 'C:/qa/x1', 'work')
  live('local_cy', 'C:/qa/y1', 'work')
  live('local_orph', 'C:/qa/orph', 'work')
  m = await U.paneModel($, 160, 700, true)
  const shown = m.otherP.flatMap(p => p.rows.map(r => r.id))
  check('a loop of starters: no crash, each chat shown once', shown.filter(x => x === 'op-local_cx').length === 1 && shown.filter(x => x === 'op-local_cy').length === 1, projects(m))
  check('a missing starter: its own folder\'s project', /orph: orph\/1\/Orphan/.test(projects(m)), projects(m))
  // 4. This chat's own nested chat in another folder, and a chat under it only its file names.
  live('local_n1', 'E:/n1', 'work', { kids: [{ id: 'local_n1kid', parent: 'local_n1' }] })
  live('local_n1kid', 'F:/k', 'work')
  m = await U.paneModel($, 160, 700, true)
  check("this chat's own nested chats (and theirs) never under Other projects", !m.otherP.some(p => p.rows.some(r => /n1/.test(r.id))), projects(m))
  // 5. Titles: the app's list, else the starter's kids list, else the file, else the folder; what it was asked last.
  U.others.clear()
  live('local_t0', 'C:/qa/titles', 'work', { kids: [{ id: 'local_t1', parent: 'local_t0', title: 'From the kids list' }, { id: 'local_t2', parent: 'local_t0' }, { id: 'local_t3', parent: 'local_t0' }] })
  live('local_t1', 'C:/qa/titles/a', 'work')
  live('local_t2', 'C:/qa/titles/b', 'work', { title: 'From its file' })
  live('local_t3', 'C:/qa/titles/c-folder', 'work')
  m = await U.paneModel($, 160, 700, true)
  const names = m.otherP.find(p => p.name === 'titles')?.rows.map(r => r.name).join(' | ')
  check('titles: its starter\'s kids list, its file, else its folder; never what it was asked', /From the kids list/.test(names) && /From its file/.test(names) && /c-folder/.test(names) && !/usage limit/.test(names), names)
  // 6. The view from the nested chat itself (its own row not in its list): its starter's project is not another project;
  // that project's chats at work list with its own.
  U.others.clear()
  U.appList.clear()
  U.noteAppList(U.listEntries(JSON.stringify(list.filter(r => r.sessionId !== 'local_51').concat([{ sessionId: 'local_k2', title: 'Sibling of shingle', cwd: 'C:\\Users\\qa\\Resolve Suite', startedBy: 'local_a7' }]))))
  await viewAs('local_51', `${RS}/roof-guide`)
  live('local_a7', RS, 'wait', { kids: [{ id: 'local_51', parent: 'local_a7' }, { id: 'local_k2', parent: 'local_a7' }] })
  live('local_k2', RS, 'work')
  live('local_s2', 'C:/qa/alpha', 'work')
  m = await U.paneModel($, 160, 700, true)
  check('from the nested chat: its starter\'s project not listed as another project', !m.otherP.some(p => /Resolve Suite/.test(p.name)) && m.otherP.some(p => p.name === 'alpha'), projects(m))
  const proj = m.projP.map(r => `${r.id}/${r.name}`).join(', ')
  check("...its chats at work listed with this chat's project's chats", /op-local_a7\/Resolve state table/.test(proj) && /op-local_k2\/Sibling of shingle/.test(proj), proj)
  // Their Details: a chat in this project.
  globalThis.__store.set('crew', { ...globalThis.__store.get('crew'), pane: { tab: 'claude', focus: 'op-local_k2' } })
  m = await U.paneModel($, 160, 700, true)
  const det = JSON.stringify(m).match(/a chat in [^"]{0,40}/g)?.join(' / ') ?? ''
  check("...their Details: a chat in this project", det === 'a chat in this project', det)
  // 7. Reading the files: a closed starter's file (not live) is read for its root, and this chat's family's for who started it.
  const disk = new Map()
  const dir = 'C:/qa-home/.claude/crew-map/chats'
  const put = (id, f, age) => disk.set(`${dir}/${id}.json`, { text: JSON.stringify(f), m: now - age })
  put('local_a7', { ...fileOf('local_a7', RS, 'idle', { kids: [{ id: 'local_51', parent: 'local_a7' }, { id: 'local_k2', parent: 'local_a7' }] }), at: now - 3 * 3600_000 }, 3 * 3600_000)
  put('local_51', fileOf('local_51', `${RS}/roof-guide`, 'work'), 1000)
  put('local_k2', fileOf('local_k2', RS, 'work'), 1000)
  put('local_s2', fileOf('local_s2', 'C:/qa/alpha', 'work'), 1000)
  const $f = { ...$, session: { ...$.session, id: async () => 'sid-qa' }, env: { get: async n => (n === 'USERPROFILE' ? 'C:/qa-home' : env[n]) }, fs: { list: async d => [...disk].filter(([k]) => k.startsWith(`${d}/`)).map(([k, v]) => ({ name: k.slice(d.length + 1), mtimeMs: v.m })), read: async k => (disk.has(k) ? disk.get(k).text : Promise.reject(new Error('none'))), exists: async k => disk.has(k), write: async () => {} } }
  U.others.clear()
  U.starters.clear()
  U.appList.clear()
  // Seen from another chat: its list says who started the shingle chat; the starter's file is 3 hours old.
  env.CLAUDE_CODE_HOST_SESSION_ID = 'local_me'
  await U.openJournal($f)
  U.noteAppList(U.listEntries(JSON.stringify(list)))
  await viewAs('local_me', 'C:/work/game')
  await U.readOthers(true)
  check('the closed starter\'s file read (not one of the live ones)', U.starters.has('local_a7') && !U.others.has('local_a7') && U.others.has('local_51'), [...U.starters.keys()].join())
  m = await U.paneModel($, 160, 700, true)
  check('...so its nested chat in a subfolder is in its project', /Resolve Suite: 51\/1\/Shingle photos/.test(projects(m)) && !m.otherP.some(p => p.name === 'roof-guide'), projects(m))
  // Seen from the shingle chat: no list row of its own; its family (the linked list) names its starter, whose file says it started it.
  U.appList.clear()
  U.starters.clear()
  U.others.clear()
  env.CLAUDE_CODE_HOST_SESSION_ID = 'local_51'
  await U.openJournal($f)
  U.noteAppList(U.listEntries(JSON.stringify([{ sessionId: 'local_a7', title: 'Resolve state table' }, { sessionId: 'local_k2', title: 'Sibling of shingle', startedBy: 'local_a7' }])), true)
  await viewAs('local_51', `${RS}/roof-guide`)
  await U.readOthers(true)
  m = await U.paneModel($, 160, 700, true)
  check('from the shingle chat, its starter closed: that project not another project; its chat at work listed with this one\'s', !m.otherP.some(p => /Resolve/.test(p.name)) && m.projP.some(r => r.id === 'op-local_k2') && m.otherP.some(p => p.name === 'alpha'), `${projects(m)} / ${m.projP.map(r => r.id)}`)
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
