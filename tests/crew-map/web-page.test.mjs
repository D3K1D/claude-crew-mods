// The page's own script (web/app.js), run in Node with a stand-in for the browser: views come in as
// the server sends them, and what the page keeps of the log is checked. (Its drawing is the browser's;
// here the elements are stand-ins that take what they are given.)
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const APP = process.env.CREW_APP || fileURLToPath(new URL('../../crew-map/web/app.js', import.meta.url))
let fails = 0
const check = (label, cond, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`)
}
const el = (find = true) => ({
  innerHTML: '',
  outerHTML: '',
  textContent: '',
  hidden: false,
  value: '',
  style: { setProperty() {} },
  dataset: {},
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  addEventListener() {},
  // (The page asks only its own boxes for a child by tag; a line it looks for is not drawn here.)
  querySelector: sel => (find && !/\[data-k=|\.lw|\.ln|\.empty|olderRow/.test(sel) ? el(false) : null),
  querySelectorAll: () => [],
  insertAdjacentHTML() {},
  remove() {},
  contains: () => false,
  getBoundingClientRect: () => ({ height: 0 }),
  setPointerCapture() {},
  scrollTop: 0,
  scrollHeight: 0,
  clientHeight: 400,
  clientWidth: 800,
})
const els = new Map()
const sent = []
let source
const context = {
  document: {
    getElementById: id => els.get(id) ?? els.set(id, el()).get(id),
    documentElement: { dataset: {} },
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: el,
    body: el(),
    activeElement: null,
  },
  window: { getSelection: () => '' },
  localStorage: (() => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k) } })(),
  fetch: async (path, o) => (sent.push({ path, body: JSON.parse(o?.body ?? '{}') }), {}),
  EventSource: class {
    constructor() {
      this.on = {}
      source = this
    }
    addEventListener(name, fn) {
      this.on[name] = fn
    }
  },
  ResizeObserver: class {
    observe() {}
  },
  CSS: { escape: s => s },
  setInterval: () => 0,
  setTimeout: () => 0,
  clearTimeout() {},
  location: { reload() {} },
  navigator: {},
  URL,
  Blob: class {},
  console,
}
vm.createContext(context)
// The script's own names (const at its top level) are read through what it is given at its end.
vm.runInContext(`${readFileSync(APP, 'utf8')}\n;globalThis.__page = { othersHtml, LOG, byKey, filt, shown, cols, sizeCol, loadCols, card, vLine, idleLine, detailLog, repoCard, askedHtml, messagesHtml, fmtReply, limitsHtml, cacheChip, ctxBar, estAmt, drawHead, seg, openCards, openCuts, openReplies, countHtml, esc, escS, logLine, SECRETS, settingsHtml, crewRows, store, setV: v => (V = v) }`, context)
const page = context.__page
const view = log => ({
  v: 'test',
  theme: 'dark',
  icons: {},
  head: { counts: [], cost: '', costRole: 'text', budget: '' },
  rows: [],
  recap: null,
  touched: { sum: '', open: '', more: '', folders: [] },
  tabs: [],
  tab: 'activity',
  q: '',
  settings: null,
  log,
  older: { left: 0, first: '' },
  logActs: { copy: 'c', download: 'd', save: 's' },
  logSave: { busy: false, at: '', file: '', summary: false },
  lines: [],
})
const push = log => source.onmessage({ data: JSON.stringify(view(log)) })
const line = (key, o = {}) => ({ key, at: Number(key.split(':')[0]), time: '10:00:00', dot: 'h0', who: 'Claude', kind: 'shell', text: 'Build the app', dur: '', ...o })

try {
  // Running, then finished: the line is the one line, and no longer running.
  push([line('1:a', { run: true, more: true })])
  check('a running line comes in', page.LOG.length === 1 && page.byKey.get('1:a')?.run === true)
  push([line('1:a', { more: true, dur: '1.2s' })])
  check('finished: the same line, no longer running', page.LOG.length === 1 && !page.byKey.get('1:a').run && page.byKey.get('1:a').dur === '1.2s', JSON.stringify(page.byKey.get('1:a')))
  check('...and the log holds that line itself, not the old one', page.LOG[0] === page.byKey.get('1:a'))
  // Failed: marked bad, still one line (its key did not change).
  push([line('1:a', { more: true, dur: '1.2s' }), line('2:b', { run: true })])
  push([line('1:a', { more: true, dur: '1.2s' }), line('2:b', { bad: true, more: true, dur: '5.0s' })])
  check('a call that fails stays one line, marked bad, not running', page.LOG.length === 2 && page.byKey.get('2:b').bad === true && !page.byKey.get('2:b').run)
  // A mark taken away goes too (a view that drops `bad`, `more`).
  push([line('1:a', { dur: '1.2s' }), line('2:b', { bad: true, more: true, dur: '5.0s' })])
  check('a mark the line no longer has goes', page.byKey.get('1:a').more === undefined)
  // A nested chat renamed: its lines keep their keys (the mod keys them by the chat's id), so the page
  // takes the new name on the same line rather than a second copy.
  push([line('3:c', { chat: 'docs', who: 'docs', text: 'Edited a.md' })])
  push([line('3:c', { chat: 'docs-build', who: 'docs-build', text: 'Edited a.md' })])
  check('a renamed nested chat: one line, with the new name', page.LOG.filter(l => l.key === '3:c').length === 1 && page.byKey.get('3:c').who === 'docs-build')
  // Lines in a view that come out of order take their place by time.
  push([line('0:z', { text: 'Earlier' }), line('4:d')])
  check('a line from earlier goes in by its time', page.LOG.map(l => l.key).join(',') === '0:z,1:a,2:b,3:c,4:d', page.LOG.map(l => l.key).join(','))
  // The filter: failures only, then one nested chat.
  Object.assign(page.filt, { kind: 'bad' })
  check('failures only: just the failed line', page.LOG.filter(page.shown).map(l => l.key).join(',') === '2:b')
  Object.assign(page.filt, { kind: '', who: 'c:docs-build' })
  check('one nested chat: just its lines', page.LOG.filter(page.shown).map(l => l.key).join(',') === '3:c')
  // Older lines: asked for on Load older, put in before the oldest, only once.
  Object.assign(page.filt, { who: '' })
  source.on.reply({ data: JSON.stringify({ older: { before: 0, lines: [line('-1:y')], end: true } }) })
  check('older lines the page did not ask for are not taken', !page.byKey.has('-1:y'))
  // Columns: their limits, and What keeps 120 (the log here is 800 wide).
  page.loadCols()
  check('the columns start at 62 / 96 / 60', page.cols.time === 62 && page.cols.who === 96 && page.cols.took === 60, JSON.stringify(page.cols))
  page.sizeCol('who', 500)
  check('a column stops at its largest (Who 200)', page.cols.who === 200)
  page.sizeCol('time', 10)
  check('and at its smallest (Time 40)', page.cols.time === 40)
  page.sizeCol('took', 100)
  page.sizeCol('who', 72)
  context.document.getElementById('body').clientWidth = 300
  page.loadCols()
  check('a narrow log keeps What at 120: Who gives way first', 300 - 8 - page.cols.time - page.cols.who - page.cols.took - 24 >= 120 && page.cols.who < 72 && page.cols.time === 40, JSON.stringify(page.cols))
  context.document.getElementById('body').clientWidth = 800
  page.loadCols()
  check('with room again, a column that gave way is back at its width', page.cols.who === 72 && page.cols.took === 100, JSON.stringify(page.cols))
  // A card's context bar: 24 wide, filled to its share (3 at least), dim, amber from 60%, red from 85%;
  // an empty slot when not known; none on a done line. The time sits in its fixed slot after it.
  page.setV(view([]))
  const row = o => ({ id: 'x', name: 'Scout', hue: 'h1', state: 'work', kind: 'edit', status: 'Writing code', object: 'a.js', time: '7m', total: 0, done: 0, progress: '', model: '', depth: 1, details: 'd', ...o })
  const bar = html => (html.match(/<span class="ctx"[^>]*>(.*?)<\/span>/) ?? [])[0] ?? ''
  check('a context bar at 40%: dim, 10 of 24 filled, says how full', /width="10"[^>]*fill="var\(--dim\)"/.test(bar(page.card(row({ ctx: 40 })))) && /title="Context 40% full"/.test(bar(page.card(row({ ctx: 40 })))), bar(page.card(row({ ctx: 40 }))))
  check('...amber from 60%, red from 85% with "compacts soon"', /var\(--amber\)/.test(bar(page.card(row({ ctx: 71 })))) && /var\(--red\)/.test(bar(page.card(row({ ctx: 90 })))) && /compacts soon/.test(bar(page.card(row({ ctx: 90 })))))
  check('...at 0% still 3 wide', /width="3"/.test(bar(page.card(row({ ctx: 0 })))))
  check('not known: the empty slot, so the bars line up', bar(page.card(row({ ctx: -1 }))) === '<span class="ctx"></span>')
  check('a done line: no bar, no slot', !page.card(row({ state: 'done', ctx: 40 })).includes('class="ctx"'))
  check('the bar comes right before the time', /class="ctx"[\s\S]*?<\/span><span class="time">7m<\/span>/.test(page.card(row({ ctx: 40 }))))
  // Details: a Claude under the one shown, one button that opens its Details.
  const dr = page.vLine({ segs: [], right: [], row: { hue: 'h3', chat: false, name: 'Atlas', state: 'work', status: 'Running tests', object: 'npm test', done: 1, total: 3, time: '6m', depth: 1, act: 'a7' } })
  check('a helper in Details: one button with its colour, name, state, what, pips and time', /^<button class="nb dr" style="--d:1" data-act="a7"/.test(dr) && dr.includes('background:var(--h3)') && />Atlas</.test(dr) && />Running tests</.test(dr) && dr.includes('class="pips"') && />6m</.test(dr), dr.slice(0, 200))
  const dc = page.vLine({ segs: [], right: [], row: { hue: 'h2', chat: true, name: 'docs-build', state: 'done', status: 'Done', object: '', done: 0, total: 0, time: '', depth: 0, act: 'a8' } })
  // Waiting on its helpers or chats: the wait colour (indigo) on its status and pips; other waits stay grey.
  const waiting = page.card(row({ state: 'wait', kind: 'wait', status: 'Waiting', object: 'for Scout', helpers: true, total: 3, done: 1 }))
  check('waiting on helpers: status and pips in the wait colour', /class="status" style="color:var\(--wait\)"/.test(waiting) && /background:var\(--wait\)/.test(waiting), waiting.slice(0, 300))
  check('waiting on something else (a command): grey', /class="status" style="color:var\(--dim\)"/.test(page.card(row({ state: 'wait', kind: 'wait', status: 'Waiting', object: 'for npm test' }))))
  check('...and a chat not read live stays grey', /class="status" style="color:var\(--dim\)"/.test(page.card(row({ state: 'wait', status: 'Waiting', helpers: true, asOf: '13:09' }))))
  check('a Details row waiting on helpers: the wait colour', page.vLine({ segs: [], right: [], row: { hue: 'h1', name: 'Scout', state: 'wait', helpers: true, status: 'Waiting', object: 'for Atlas', done: 0, total: 0, time: '', depth: 0, act: 'a9' } }).includes('color:var(--wait)'))
  check("a section's title gets the space above it", /^<div class="vl gh"/.test(page.vLine({ head: true, segs: [{ t: 'Steps', b: true, role: 'dim' }], right: [] })))
  // ── The other chats in this project ──
  const sib = (id, o = {}) => ({ id: `chat-${id}`, name: `Chat ${id}`, title: `Chat ${id}: a long title for it`, hue: 'h3', state: 'idle', kind: 'idle', status: 'Idle', object: '', time: '', total: 0, done: 0, progress: 'main · game', model: '', depth: 0, details: `d${id}`, idle: true, ago: '2h', plain: true, ...o })
  const busy = [sib('a', { state: 'you', idle: false, status: 'Needs you', ask: 'Allow this?', where: 'its own chat · answer there' }), sib('b', { state: 'work', idle: false, status: 'Writing code', object: 'a.js', ctx: 30, plain: false })]
  // Every chat card shows its bubble after the sprite; a helper's card does not.
  const busyHtml = busy.map(r => page.card({ ...r, chat: true })).join('')
  check('a project chat at work or needing you: an ordinary card with its bubble (its title whole in the tooltip, no indent)', /class="card you/.test(busyHtml) && /title="Chat b: a long title for it">Chat b</.test(busyHtml) && /its own chat · answer there/.test(busyHtml) && /class="bub"[^>]*stroke="var\(--h3\)"/.test(busyHtml), busyHtml.slice(0, 400))
  check("...a helper's card: no bubble", !/class="bub"/.test(page.card(row({}))))
  const idle = page.idleLine(sib('c'))
  check('an idle chat: a compact row: a dim bubble, its name, Idle, where it works, Details, when', /^<div class="pidle" data-card="chat-c"><span class="bslot"><svg class="bub"[^>]*stroke="var\(--dim\)"/.test(idle) && /title="Chat c: a long title for it">Chat c</.test(idle) && />Idle</.test(idle) && /faint">main · game</.test(idle) && /data-act="dc"[^>]*>Details</.test(idle) && /class="time">2h</.test(idle), idle)
  // Their lines: only while the Who list picks the project or one of its chats.
  const own = line('9:own')
  const theirs = line('9:proj', { chat: 'Chat b', proj: 'b' })
  Object.assign(page.filt, { who: '', kind: '' })
  check("Everyone: this chat's lines, not the project's", page.shown(own) && !page.shown(theirs))
  Object.assign(page.filt, { who: 'p:*' })
  check('Whole project: its lines only', page.shown(theirs) && !page.shown(own))
  Object.assign(page.filt, { who: 'p:b' })
  check('...one chat in it: its lines', page.shown(theirs))
  Object.assign(page.filt, { who: 'p:c' })
  check('...another: not these', !page.shown(theirs))
  Object.assign(page.filt, { who: 'c:Chat b' })
  check('a nested-chat pick never shows a project chat of the same name', !page.shown(theirs))
  Object.assign(page.filt, { who: '' })
  // Details' Log: "Log" (no "newest first"), Load older when more are saved, the lines oldest first as Activity draws them.
  const dlines = [line('5:x', { text: 'Reading a.ts', more: true }), line('6:y', { text: 'Editing b.ts' })]
  page.setV({ ...view([]), detail: { lines: dlines, left: 0 } })
  let dh = page.detailLog()
  check("Details' Log: titled Log, then its lines in order, as the log's lines", /^<div class="vl gh"><span class="b" style="color:var\(--dim\)">Log<\/span><\/div>/.test(dh) && !/newest first|older/.test(dh) && dh.indexOf('Reading a.ts') < dh.indexOf('Editing b.ts') && (dh.match(/class="lw"/g) ?? []).length === 2 && /class="ln can"/.test(dh), dh.slice(0, 300))
  page.setV({ ...view([]), detail: { lines: dlines, left: 340 } })
  dh = page.detailLog()
  check('...with "Load 200 older" at its top when more are saved', /data-dolder="1"/.test(dh) && dh.indexOf('Load 200 older') < dh.indexOf('Reading a.ts') && /340 more saved/.test(dh))
  page.setV({ ...view([]), detail: { lines: dlines, left: 37 } })
  dh = page.detailLog()
  check('...fewer than 200 left: the button says how many it loads', dh.includes('Load 37 older') && !dh.includes('Load 200'), dh.slice(0, 300))
  // The line count: the lines here and those still saved before them (a reload sends fewer, the count stays).
  page.setV({ ...view([page.LOG[0]]), older: { left: 120, first: '09:00' } })
  const ln = page.LOG.filter(l => !l.proj).length
  const wasF = { ...page.filt }
  Object.assign(page.filt, { who: '', kind: '' })
  check('the line count takes in the lines still saved before the oldest here', page.countHtml() === `<span class="w">${ln + 120} lines</span>`, page.countHtml())
  Object.assign(page.filt, wasF)
  page.setV({ ...view([]), detail: { lines: [], left: 0 } })
  check('...and no Log section without lines', page.detailLog() === '')
  // The repository card: the band (repository, fork, branch, ahead, behind), then chips, badges and Details.
  const gc = {
    repo: 'acme/adapter-demo', repoN: 'adapter-demo', origin: 'github.com/acme/adapter-demo', fork: 'upstream/adapter-demo', branch: 'fix/fixture-adapter', worktree: false, conflict: false, ahead: 2, behind: 4, act: 'g1', open: false,
    chips: [{ t: '3 changed', n: '3 ~', role: 'text' }, { t: '1 staged', n: '1 +', role: 'text' }, { t: '1 new', n: '', role: 'dim' }],
    badges: [{ t: '#42 approved', n: '#42', role: 'green' }, { t: '✓ CI', n: '✓', role: 'green' }],
  }
  const rc = page.repoCard(gc)
  check('the repository card: owner/name (its name at 450 px), the full origin on hover, a fork badge', /^<div class="repo"><div class="rband">/.test(rc) && /class="rname" title="github.com\/acme\/adapter-demo"><span class="w">acme\/adapter-demo<\/span><span class="n">adapter-demo<\/span>/.test(rc) && /class="rbadge fork dim" title="fork of upstream\/adapter-demo">fork</.test(rc), rc.slice(0, 500))
  check('...the branch (cut first, whole on hover), ↑2, and ↓4 behind in amber (↓4 at 450 px, arrows at normal weight)', /class="rbr" title="fix\/fixture-adapter">fix\/fixture-adapter/.test(rc) && /<span class="fix dim"><span style="font-weight:400">↑<\/span>2<\/span>/.test(rc) && /<span class="fix amber b"><span class="w"><span style="font-weight:400">↓<\/span>4 behind<\/span><span class="n"><span style="font-weight:400">↓<\/span>4<\/span>/.test(rc))
  check('...its changes as chips, "new" on a wide page only', /<span class="w"><span class="chip" style="color:var\(--text\);font-weight:400">3 changed<\/span><\/span><span class="n"><span class="chip"[^>]*>3 ~<\/span>/.test(rc) && /<span class="w"><span class="chip" style="color:var\(--dim\);font-weight:400">1 new<\/span><\/span>(?!<span class="n">)/.test(rc))
  check('...the pull request and CI as badges, then Details (the Git tab)', /class="rbadge" style="color:var\(--green\);font-weight:400">#42 approved</.test(rc) && /class="rbadge"[^>]*>✓ CI</.test(rc) && /data-act="g1"[^>]*>Details</.test(rc) && rc.indexOf('#42 approved') < rc.indexOf('>Details<'))
  check('...the Git tab open: "Hide"', /data-act="g1"[^>]*>Hide</.test(page.repoCard({ ...gc, open: true })))
  const cf = page.repoCard({ ...gc, conflict: true, chips: [{ t: '2 conflicts', n: '2 ✕', role: 'red', b: true, tint: true }] })
  check('...a conflict: the card and branch icon red, the chip bold on a red tint', /^<div class="repo conflict">/.test(cf) && /class="bico"[^>]*stroke="var\(--red\)"/.test(cf) && /class="chip tint" style="color:var\(--red\);font-weight:700">2 conflicts/.test(cf))
  const nr = page.repoCard({ ...gc, fork: undefined, badges: [{ t: 'no remote', role: 'faint', bare: true }] })
  check('...no remote: no fork badge, a faint "no remote" instead of badges', !/fork/.test(nr) && /<span class="fix" style="color:var\(--faint\);font-weight:400">no remote</.test(nr) && !/rbadge/.test(nr))
  const off = page.repoCard({ off: 'Not a git repository' })
  check('...not a repository: the band only, faint, no Details', /^<div class="repo off"><div class="rband"><svg[^>]*stroke="var\(--faint\)"/.test(off) && /faint">Not a git repository/.test(off) && !/data-act|rl2/.test(off), off)
  check('...no git read yet: no card', page.repoCard(null) === '')
  // Details: Asked, a fold (closed: its first line; open: when, then the whole text); kept per Claude in this browser.
  const ask = { key: 'main', text: 'Fix the loader.\nKeep the live adapter as it is.', when: '11:25' }
  page.store.set('crew.asked.main', null)
  let ah = page.vLine({ segs: [], right: [], asked: ask })
  check('Asked, closed: a fold button and its first line, faint', /data-asked="main" aria-expanded="false">▸ Asked</.test(ah) && /faint">· Fix the loader.</.test(ah) && !/class="asked"/.test(ah), ah)
  page.store.set('crew.asked.main', 'open')
  ah = page.vLine({ segs: [], right: [], asked: ask })
  check('...open: when, and the whole text under it', /aria-expanded="true">▾ Asked</.test(ah) && /faint">· 11:25</.test(ah) && ah.includes('<div class="asked">Fix the loader.\nKeep the live adapter as it is.</div>'), ah)
  page.store.set('crew.asked.main', null)
  // Messages: the last replies, oldest first, each with its time; folded to 3 lines, opened formatted.
  page.setV({ ...view([]), detail: { lines: [], left: 0, replies: [{ at: 1, time: '11:25:05', text: 'First reply' }, { at: 2, time: '11:40:10', text: 'Done.\n\n- one\n- two' }] } })
  let mh = page.messagesHtml()
  check('Messages: its title and how many ("· 2"), then each reply with its time (short at 450 px), folded, "show all" hidden until cut', /Messages<\/span><span class="faint">· 2</.test(mh) && mh.indexOf('First reply') < mh.indexOf('Done.') && mh.includes('<span class="w">11:25:05</span><span class="n">11:25</span>') && (mh.match(/class="rx"/g) ?? []).length === 2 && /data-reply="1" hidden>show all/.test(mh), mh.slice(0, 400))
  page.openReplies.add('2')
  mh = page.messagesHtml()
  check('...an opened one: formatted, and "show less"', /<div class="rf"><div class="rpp">Done.<\/div><div class="rli">/.test(mh) && /data-reply="2">show less/.test(mh), mh.slice(-400))
  page.openReplies.delete('2')
  page.setV({ ...view([]), detail: { lines: [], left: 0, replies: [] } })
  check('...no Messages without replies', page.messagesHtml() === '')
  const fr = page.fmtReply('Para one\nstill one\n\n- item a\n2. item b\n\n```js\nconst x = 1\n```')
  check('an opened reply: paragraphs, list items (• or their number), code in a box', fr.includes('<div class="rpp">Para one\nstill one</div>') && fr.includes('<div class="rli"><span class="dim">•</span><span>item a</span></div>') && fr.includes('<span class="dim">2.</span><span>item b</span>') && fr.includes('<div class="rcode">const x = 1</div>'), fr)
  // A card that opens: its id on it, the › mark, and open (exp, ▾) while kept open.
  const cc = page.card(row({ id: 'atlas' }))
  check('a card: its id, its object and step marked to measure, a mark to show when cut', /data-card="atlas"/.test(cc) && /class="cut obj /.test(cc) && /class="cmark" aria-hidden="true">›</.test(cc), cc.slice(0, 300))
  page.openCards.add('atlas')
  const co = page.card(row({ id: 'atlas', object: 'src/a.js and its tests', total: 3, done: 1, progress: 'Step 2 of 3 · Run the adapter tests offline' }))
  check('...opened: exp and ▾, line 1 and 2 as before, the whole object and the whole step in blocks under them', /class="card[^"]* exp"/.test(co) && /class="cmark" aria-hidden="true">▾</.test(co) && co.includes('</div><div class="xobj">src/a.js and its tests</div><div class="l2">') && co.includes('</div><div class="xstp">Run the adapter tests offline</div>'), co)
  // A card without steps, opened when only its object was cut: the object whole, its progress not again.
  page.openCuts.set('atlas', { obj: true, stp: false })
  const cn = page.card(row({ id: 'atlas', state: 'thinking', status: 'Thinking', object: '· found two failing tests: the fixture loader and the retry count', total: 0, done: 0, progress: '91 actions so far' }))
  check('...opened without steps, only the object cut: the whole object below, "91 actions so far" said once', cn.includes('<div class="xobj">· found two failing tests: the fixture loader and the retry count</div>') && !cn.includes('xstp') && cn.split('91 actions so far').length === 2, cn)
  page.openCuts.set('atlas', { obj: false, stp: true })
  const cs = page.card(row({ id: 'atlas', object: 'a.js', total: 3, done: 1, progress: 'Step 2 of 3 · Run the adapter tests offline against the recorded fixtures' }))
  check('...opened with steps, only the step cut: the whole step once below, the object not again', !cs.includes('xobj') && cs.split('Run the adapter tests offline against the recorded fixtures').length === 3 && cs.includes('<div class="xstp">Run the adapter tests offline against the recorded fixtures</div>'), cs)
  page.openCuts.delete('atlas')
  page.openCards.delete('atlas')

  // A likely secret (between the mod's marks): dots wherever it is drawn; in a log line a masked value a
  // click shows; its value never in the page's HTML.
  const SEC = ['QAfake', '0000', 'pretend'].join('')
  const marked = `export TOKEN=\uE002${SEC}\uE003 && npm run deploy`
  check('a marked secret: dots in plain text (a card, a tooltip), the rest as it was', page.esc(marked) === 'export TOKEN=•••••• &amp;&amp; npm run deploy')
  const ll = page.logLine({ key: '9:s', at: 9, time: '10:00:00', dot: 'h0', who: 'Claude', kind: 'shell', text: marked, dur: '1s' })
  check('...in a log line: a masked value to click (dotted, a tooltip saying what it is), its value not in the HTML', /<span class="secret" data-sec="\d+" role="button" tabindex="0" aria-label="hidden secret, press to show" title="A likely secret, masked\. Click to show it for a few seconds\.">••••••<\/span>/.test(ll) && !ll.includes(SEC) && page.SECRETS.includes(SEC), ll)
  const a2 = page.askedHtml({ key: 'main', text: marked, when: '10:00' })
  check('...in Asked too', a2.includes('class="secret"') && !a2.includes(SEC), a2)

  // Settings (design B): a label with its hint, the control at the right; switches, a radio list, lists, a budget box.
  const S0 = { themes: [{ t: 'Auto', on: false, act: 't1' }, { t: 'Light', on: false, act: 't2' }, { t: 'Dark', on: true, act: 't3' }], budget: 10, editor: 'code', hideOutside: false, outside: ['o0', 'o1'], demoOn: false, demo: 'dm', demoStop: 'ds', autoSave: false, autoActs: ['a0', 'a1'], testToasts: false, toastActs: ['x0', 'x1'], github: true, githubActs: ['g0', 'g1'], version: '1.14.0' }
  const sh = page.settingsHtml(S0)
  const labels = sh.split('<div class="set">').slice(1).map(r => `${(r.match(/<span class="lt">((?:<span[^>]*>[^<]*<\/span>)+|[^<]*)<\/span>/)?.[1] ?? '').replace(/<[^>]+>/g, '|')}: ${(r.match(/<span class="hint" id="hint\d+">(.*?)<\/span><\/div>$/)?.[1] ?? '').replace(/<[^>]+>/g, '')}`)
  check('Settings: every row a label (its control beside it) and a one-line hint under both, in the design\'s words', JSON.stringify(labels) === JSON.stringify(['Theme: Colours of this page', 'Budget: Alerts at 50, 80, 100%', 'Open files in: Where a clicked file opens', '|Files outside project||Outside files|: Show them in Touched and Files', 'Save log: Saves to .claude/crew-logs with a summary', 'Test pop-ups: When a test run ends', 'GitHub info: Uses the GitHub CLI', "CLAUDE.md: This project's instructions for ClaudeInstructions for Claude", '|Check Claude follows instructions||Check instructions|: Claude says your name in every reply. A reply without it is flagged and the chat reminded.Claude says your name in every reply; a miss is flagged', 'Disk watch: Drive health and heavy writing, at the bottom of the crewDrive health and heavy writing', 'Demo: A pretend session', 'Version: ']), JSON.stringify(labels))
  check('...the theme a radio list, the chosen one checked and the one tab stop, its hint describing it', /role="radiogroup" aria-label="Theme" aria-describedby="hint1"/.test(sh) && /class="radio lit" role="radio" aria-checked="true" tabindex="0" data-fk="theme-Dark" data-act="t3"><span class="dot"><\/span>Dark/.test(sh) && /class="radio" role="radio" aria-checked="false" tabindex="-1" data-fk="theme-Auto" data-act="t1"/.test(sh) && sh.includes('<span class="hint" id="hint1">Colours of this page</span>'))
  check('...on/off as switches that set the other value: Show/Hide, Off, On', /class="sw lit" role="switch" aria-checked="true" aria-label="Files outside project" aria-describedby="hint4" data-fk="sw-Files outside project" data-act="o1"><span><\/span><\/button><span class="swt lit">Show<\/span>/.test(sh) && /class="sw" role="switch" aria-checked="false" aria-label="Test pop-ups" aria-describedby="hint6" data-fk="sw-Test pop-ups" data-act="x1"><span><\/span><\/button><span class="swt">Off<\/span>/.test(sh) && /aria-label="GitHub info" aria-describedby="hint7" data-fk="sw-GitHub info" data-act="g0"><span><\/span><\/button><span class="swt lit">On<\/span>/.test(sh))
  check('...Open files in and Save log as lists, the chosen one selected', /<select id="editor" class="sel" aria-label="Open files in" aria-describedby="hint3"><option value="code" selected>VS Code<\/option><option value="cursor">Cursor<\/option><option value="system">Default app<\/option><\/select>/.test(sh) && /<select id="autosave" class="sel" aria-label="Save log" aria-describedby="hint5"><option value="manual" selected>Manual<\/option><option value="task">After each task<\/option><\/select>/.test(sh))
  check('...the budget a "$" box with Set and Clear (both buttons), a place for its note', /<span class="inp"><span class="dim">\$<\/span><input id="budget" type="number" min="0" step="1" value="10" placeholder="none" aria-label="Budget in dollars" aria-describedby="hint2"><\/span><button class="btn" data-budget="set" data-fk="budget-set" aria-describedby="hint2">Set<\/button><button class="btn ghost" data-budget="clear" data-fk="budget-clear" aria-describedby="hint2">Clear<\/button>/.test(sh) && sh.includes('<span id="bnote" class="amber" role="status"></span>'))
  check('...Try demo a button; the version plain text', sh.includes('<button class="btn" data-act="dm" data-fk="demo" aria-describedby="hint11">▶ Try demo</button>') && sh.includes('<span class="faint">Claude Crew 1.14.0</span>') && !sh.includes('data-hint'))
  const sh2 = page.settingsHtml({ ...S0, demoOn: true, autoSave: true, hideOutside: true })
  check('...while the demo plays, "Demo running" in green and Stop demo; After each task and Hide as set', sh2.includes('<span class="green">Demo running</span><button class="btn" data-act="ds" data-fk="demo" aria-describedby="hint11">■ Stop demo</button>') && !sh2.includes('Try demo') && /<option value="task" selected>After each task/.test(sh2) && /class="sw" role="switch" aria-checked="false" aria-label="Files outside project" aria-describedby="hint4" data-fk="sw-Files outside project" data-act="o0"><span><\/span><\/button><span class="swt">Hide/.test(sh2))

  // Many chats: an idle nested chat is one line; chats not called to for 24 hours fold into one row per group.
  const T = Date.now()
  const HOUR = 3_600_000
  const crow = (id, o = {}) => ({ id: `chat-${id}`, name: id, title: `Title ${id}`, state: 'idle', status: 'Idle', kind: 'idle', object: '', time: '', total: 0, done: 0, progress: '', depth: 1, request: [], details: `d${id}`, chat: true, group: 'me', place: 'main · game', at: T - 25 * 60_000, ...o })
  const nested = [
    { id: 'main', name: 'Claude', state: 'wait', status: 'Waiting', kind: 'wait', object: 'for kids', time: '', total: 0, done: 0, progress: '', depth: 0, request: [] },
    crow('busy', { state: 'work', status: 'Working', kind: 'edit', at: T - 60_000 }),
    crow('busy~h1', { chat: undefined, state: 'done', status: 'Done', group: undefined, depth: 2 }),
    crow('recent'),
    crow('recent~h1', { chat: undefined, state: 'done', status: 'Done', group: undefined, depth: 2 }),
    crow('old1', { at: T - 26 * HOUR }),
    crow('old1kid', { depth: 2, group: 'old1', at: T - 30 * HOUR }),
    crow('old2', { at: T - 6 * 24 * HOUR }),
    crow('keeper', { at: T - 29 * HOUR }),
    crow('keeperkid', { depth: 2, group: 'keeper', state: 'work', status: 'Working', kind: 'edit', at: T - 60_000 }),
  ]
  const proj = [
    { ...crow('pbusy', { state: 'work', status: 'Working', depth: 0, group: 'project' }), idle: false },
    { ...crow('pidle', { depth: 0, group: 'project', at: T - 40 * 60_000 }), idle: true, ago: '40m' },
    { ...crow('pold', { depth: 0, group: 'project', at: T - 2 * 24 * HOUR }), idle: true, ago: '2d' },
  ]
  page.store.set('crew.fold.me', null)
  const cr = page.crewRows(nested, proj)
  const order = [...cr.matchAll(/data-card="chat-([\w~]+)"|data-fold="(\w+)"/g)].map(m => m[1] ?? `fold:${m[2]}`).join(',')
  check('chats: at work a card, idle in the last 24 hours one line, older folded last in their group; an older one with a chat at work under it stays', order === 'busy,busy~h1,recent,keeper,keeperkid,fold:me,pbusy,pidle,fold:project', order)
  check('...an idle nested chat: the one-line row at its indent, where it works, its time once at the right', /<div style="margin-left:20px"><div class="pidle" data-card="chat-recent">/.test(cr) && /data-card="chat-recent">.*?<span class="cut obj faint">main · game<\/span>.*?<span class="time">25m<\/span>/.test(cr) && !cr.includes('last active 25m'))
  check("...an idle chat's done helpers only in its Details; a working chat's still show", !cr.includes('chat-recent~h1') && cr.includes('chat-busy~h1'))
  check('...the fold: a dashed button, ▸, the count of every older chat (theirs too), "last active 1d–6d ago", show', /<button class="foldrow" data-fold="me" data-fk="fold-me" aria-expanded="false" style="margin-left:20px;width:calc\(100% - 20px\)"><span class="fa dim">▸<\/span><svg[^>]*>.*?<\/svg><span class="fix">3 older chats<\/span><span class="cut faint"><span class="w">· last active 1d–6d ago<\/span><span class="n">· 1d–6d ago<\/span><\/span><span class="fix dim small u">show<\/span><\/button>/.test(cr), cr.match(/<button class="foldrow" data-fold="me".{0,500}/)?.[0])
  check("...the project's older chats: their own fold, at no indent, after its chats (one: \"1 older chat\", \"2d ago\")", /data-fold="project" data-fk="fold-project" aria-expanded="false" style="margin-left:0px;width:calc\(100% - 0px\)">.*?<span class="fix">1 older chat<\/span><span class="cut faint"><span class="w">· last active 2d ago<\/span>/.test(cr))
  check('...folded, its chats not drawn', !/chat-old1"|chat-old2"|chat-old1kid"|chat-pold"/.test(cr))
  page.store.set('crew.fold.me', 'open')
  const cr2 = page.crewRows(nested, proj)
  const order2 = [...cr2.matchAll(/data-card="chat-([\w~]+)"|data-fold="(\w+)"/g)].map(m => m[1] ?? `fold:${m[2]}`).join(',')
  check('...opened (remembered in this browser): ▾, hide, and its chats right under it, newest first, one line each at its indent, a chat\'s own chats one step in under it', order2.startsWith('busy,busy~h1,recent,keeper,keeperkid,fold:me,old1,old1kid,old2,') && /data-fold="me" data-fk="fold-me" aria-expanded="true"[^>]*><span class="fa dim">▾/.test(cr2) && cr2.includes('>hide</span>') && /<div style="margin-left:40px"><div class="pidle" data-card="chat-old1kid">/.test(cr2) && /<div style="margin-left:20px"><div class="pidle" data-card="chat-old1">/.test(cr2), order2)
  // The 24-hour edge: called to 23 h 59 min ago still shows; 24 h 1 min ago goes in the fold.
  // Other projects: a finished one below, "Finished 4m", its fold closed unless opened here; the counts the active ones'.
  page.store.set('crew.fold.others', 'open')
  const opRow = (id, extra = {}) => ({ id, name: id, title: id, hue: 'h1', state: 'work', kind: 'msg', status: 'Working', object: '', time: '', total: 0, done: 0, progress: 'C:/qa', depth: 1, request: [], details: 'd', chat: true, ...extra })
  const act = { key: 'ka', name: 'qa-a', root: 'C:/qa/qa-a', pc: 'p0', you: 0, work: 1, open: 'o', rows: [opRow('op-a')] }
  const fin = { key: 'kb', name: 'qa-b', root: 'C:/qa/qa-b', pc: 'p1', you: 0, work: 0, finished: Date.now() - 4 * 60_000, open: 'o', rows: [opRow('op-b', { state: 'idle', status: 'Idle', ago: '5m' })] }
  let oh = page.othersHtml([act, fin])
  check('Other projects: the count is the active ones\' ("1 with active chats")', /· 1 with active chats/.test(oh), oh.slice(0, 300))
  check('...a finished one calm, "Finished" and its time in the time column, its fold closed, no rows shown', /<div class="pfold calm"[^>]*><button class="pfoldb" data-pfold="kb" data-pfin="1"[^>]*aria-expanded="false"><span class="fa">▸<\/span><span class="pnm"[^>]*>qa-b<\/span><span class="dim cut pfin">Finished<\/span><span class="time">4m<\/span>/.test(oh) && !/data-card="op-b"/.test(oh), oh.match(/data-pfold="kb".{0,300}/)?.[0])
  page.store.set('crew.fold.op.kb', 'open')
  oh = page.othersHtml([act, fin])
  check('...opened here: its chats as idle lines one step in, "last active 5m ago", the time at the right', /<div class="pidl" style="--d:2"><div class="pidle[^"]*" data-card="op-b"/.test(oh) && /<span class="cut obj faint"><span class="w">last active 5m ago<\/span><span class="n">5m ago<\/span><\/span>/.test(oh) && /<span class="time">5m<\/span>/.test(oh), oh.match(/data-card="op-b".{0,400}/)?.[0])
  // This project's older chats: the fold counts every one (here 45), though only the newest 30 came; Load older for the rest.
  const olds = Array.from({ length: 30 }, (_, i) => ({ ...crow(`po${i}`, { depth: 0, group: 'project', at: T - (2 + i) * 24 * HOUR }), idle: true, ago: `${2 + i}d` }))
  page.store.set('crew.fold.project', 'open')
  const oldMany = page.crewRows([nested[0]], olds, { n: 45, newest: T - 2 * 24 * HOUR, oldest: T - 50 * 24 * HOUR, more: 'om' })
  check('the older fold: a true count (45, not the 30 drawn), the range of all of them', /<span class="fix">45 older chats<\/span>/.test(oldMany) && /last active 2d–50d ago/.test(oldMany), oldMany.match(/data-fold="project".{0,500}/)?.[0])
  check('...opened: the 30 newest, then Load 30 older and how many more', (oldMany.match(/data-card="chat-po/g) ?? []).length === 30 && /data-act="om"[^>]*><span class="w">Load 15 older<\/span>/.test(oldMany) && /15 more/.test(oldMany), oldMany.slice(-400))
  const all45 = page.crewRows([nested[0]], olds, { n: 30, newest: T - 2 * 24 * HOUR, oldest: T - 31 * 24 * HOUR, more: '' })
  check('...all drawn: no Load older', !/data-fk="fmore-project"/.test(all45))
  page.store.set('crew.fold.project', null)
  check('...closed: no Load older either', !/fmore/.test(page.crewRows([nested[0]], olds, { n: 45, newest: T - 2 * 24 * HOUR, oldest: T - 50 * 24 * HOUR, more: 'om' })))
  page.store.set('crew.fold.op.kb', null)
  oh = page.othersHtml([fin])
  check('...only finished ones left: the fold still shows, with no count', /Other projects/.test(oh) && !/with active chats/.test(oh))
  const edge = page.crewRows([nested[0], crow('e2359', { at: T - 24 * HOUR + 60_000 }), crow('e2401', { at: T - 24 * HOUR - 60_000 })], [{ ...crow('p2359', { depth: 0, group: 'project', at: T - 24 * HOUR + 60_000 }), idle: true, ago: '23h' }, { ...crow('p2401', { depth: 0, group: 'project', at: T - 24 * HOUR - 60_000 }), idle: true, ago: '1d' }])
  const eorder = [...edge.matchAll(/data-card="chat-([\w~]+)"|data-fold="(\w+)"/g)].map(m => m[1] ?? `fold:${m[2]}`).join(',')
  check('the 24-hour edge: 23 h 59 min a line, 24 h 1 min in the fold, here open (nested and project chats)', eorder === 'e2359,fold:me,e2401,p2359,fold:project', eorder)
  // A chat in the open fold is called to: it leaves the fold at once, at work; the fold stays open.
  const woke = nested.map(r => (r.id === 'chat-old2' ? { ...r, state: 'work', status: 'Working', kind: 'edit', at: T } : r))
  const cr3 = page.crewRows(woke, proj)
  const order3 = [...cr3.matchAll(/data-card="chat-([\w~]+)"|data-fold="(\w+)"/g)].map(m => m[1] ?? `fold:${m[2]}`).join(',')
  check('a chat in the fold called to: out of it at once, a card at work; the fold still open, one fewer in it', /old2/.test(order3.split('fold:me')[0]) && /data-fold="me"[^>]*aria-expanded="true"[^]*?2 older chats/.test(cr3) && /data-card="chat-old2"/.test(cr3) && !/class="pidle[^"]*" data-card="chat-old2"/.test(cr3), order3)
  check("...its Details button keeps its focus key", cr3.includes('data-fk="det-chat-old2"'))
  // 25 project chats called to today: every one shows, each one line, none folded.
  const many = Array.from({ length: 25 }, (_, i) => ({ ...crow(`p${i}`, { depth: 0, group: 'project', at: T - (i + 1) * 50 * 60_000 }), idle: true, ago: `${i}h` }))
  const cr4 = page.crewRows([nested[0]], many)
  check('25 idle project chats called to today: all 25 shown, as one-line rows, no fold', (cr4.match(/class="pidle/g) ?? []).length === 25 && !cr4.includes('data-fold="project"'), (cr4.match(/class="pidle/g) ?? []).length)
  page.store.set('crew.fold.me', null)
  // Usage limits: name (short on a narrow page), a bar, the percent, when it resets (wide); amber and bold from 80%, red from 95%.
  const lh = page.limitsHtml([{ name: '5-hour', short: '5h', pct: 42, reset: '3:10 pm', role: '', title: '5-hour limit: 42.3% used · resets 3:10 pm' }, { name: 'week', short: 'wk', pct: 81, reset: 'Fri', role: 'amber', title: 'Week limit: 81% used · resets Fri' }])
  check('the limits: each its name, bars 40 wide (28 narrow), percent and reset, its tooltip', (lh.match(/class="lim"/g) ?? []).length === 2 && lh.includes('<span class="w">5-hour</span><span class="n">5h</span>') && lh.includes('<svg width="40" height="5"') && lh.includes('<svg width="28" height="5"') && lh.includes('title="5-hour limit: 42.3% used · resets 3:10 pm"') && lh.includes('<span class="faint w">· resets 3:10 pm</span>'), lh.slice(0, 500))
  check('...below 80% the percent plain, from 80% amber and bold', lh.includes('<span style="color:var(--text)">42%</span>') && lh.includes('<span style="color:var(--amber);font-weight:700">81%</span>') && lh.includes('<rect width="12" height="5" rx="2.5" fill="var(--dim)"/>'), lh)
  check('...none reported: an empty line (hidden)', page.limitsHtml([]) === '')
  // The cache chip: warm counts down in whole minutes, rounded down (12.5 left is 12; the last one "< 1 min"); cold says what the next message costs, an estimate.
  const warm = page.cacheChip({ exp: Date.now() + 12.5 * 60_000, ttl: '5m', next: '$1.80', warm: '$0.07' })
  check('cache warm: a dim chip, the clock, "cache warm · 12 min" ("warm 12m" narrow), what it means', /^<span class="cache dim" data-cache=/.test(warm) && warm.includes('M8 5v3.2l2 1.3') && warm.includes('<span class="w">cache warm · 12 min</span><span class="n">warm 12m</span>') && warm.includes('title="Cache warm: the next message within 12 min reads the context from the cache."'), warm)
  const cold = page.cacheChip({ exp: 0, ttl: '1h', next: '$1.80', warm: '$0.07' })
  check('cache cold: text colour, the other icon, "next ≈ $1.80" with the estimate underlined', /^<span class="cache text"/.test(cold) && cold.includes('M8 2v12M3 5l10 6M13 5L3 11') && cold.includes('<span class="w">cache cold · next ≈ <span class="est">$1.80</span></span><span class="n">cold · ≈ <span class="est">$1.80</span></span>') && /Estimated from its size at list prices/.test(cold), cold)
  const guess = page.cacheChip({ exp: Date.now() + 30.5 * 60_000, ttl: '1h', next: '$1.80', warm: '$0.07', guess: true })
  check("...an older engine's guess: the time marked ≈", guess.includes('cache warm · ≈ 30 min') && guess.includes('warm ≈ 30m'), guess)
  const last = page.cacheChip({ exp: Date.now() + 50_000, ttl: '5m', next: '$1.80', warm: '$0.07' })
  check('...under a minute left: "< 1 min" ("< 1m" narrow), the tooltip too, never "1 min"', last.includes('cache warm · &lt; 1 min') || last.includes('cache warm · < 1 min') ? last.includes('title="Cache warm: a message within the next minute reads the context from the cache."') && !last.includes('within &lt;') : false, last)
  const withChip = page.card(row({ id: 'main', name: 'Claude', state: 'idle', kind: 'idle', status: 'Idle', cache: { exp: 0, ttl: '5m', next: '$0.60', warm: '$0.02' } }))
  check('a card after its turn: the chip on line 2, right before Details', /<span class="cache text"[^]*<\/span><button class="nb u fix" data-act="d"/.test(withChip), withChip.slice(-700))
  const you = page.card(row({ id: 'main', name: 'Claude', state: 'you', ask: 'Allow npm test?', where: '', cache: { exp: Date.now() + 60_000, ttl: '5m', next: '$0.60', warm: '$0.02' } }))
  check('...and a card that needs you', /<span class="cache dim"[^]*<button class="nb u fix" data-act="d"/.test(you))
  check('...none without a cache (a helper)', !page.card(row({ state: 'idle' })).includes('class="cache'))
  // The context bar: a tick where auto-compaction runs; amber from 60% of it, red from 85%; what it means on hover.
  const cb = page.ctxBar(50, { cpt: 80 })
  check('the context bar: a 1px tick 10px tall at the compaction point, amber from 48% of a point at 80%', cb.includes('<rect x="18.7" y="-2" width="1" height="10" fill="var(--dim)"/>') && cb.includes('fill="var(--amber)"') && cb.includes('title="50% · compacts at 80%"'), cb)
  check('...red from 85% of it (68%)', page.ctxBar(70, { cpt: 80 }).includes('fill="var(--red)"') && page.ctxBar(40, { cpt: 80 }).includes('fill="var(--dim)"'))
  const cOff = page.ctxBar(62, { cptOff: true })
  check('...auto-compact off: no tick, the old colours, and it says so', !cOff.includes('height="10"') && cOff.includes('fill="var(--amber)"') && cOff.includes('title="62% · auto-compact off"'), cOff)
  check('...not known: as before', page.ctxBar(62).includes('title="Context 62% full"'))
  // Estimates: "≈", a dotted underline and what it's based on.
  check('an estimate: ≈ before the amount, which is underlined, and its tooltip', page.estAmt('$3.18 · Claude $2.37') === '≈ <span class="est" title="Estimated from list prices: the tokens Claude Code reports, at API prices">$3.18</span> · Claude ≈ <span class="est" title="Estimated from list prices: the tokens Claude Code reports, at API prices">$2.37</span>')
  const done = page.card(row({ state: 'done', kind: 'done', status: 'Done', object: '$0.42' }))
  check("a done helper's cost: an estimate", done.includes('≈ <span class="est"'), done.slice(0, 400))
  page.setV({ ...view([]), head: { counts: [], cost: '$1.84', costRole: 'text', budget: '', costEst: 'Estimated from list prices: the tokens Claude Code reports, at API prices' } })
  page.drawHead()
  const hh = context.document.getElementById('head').innerHTML
  check("the header's cost, when estimated: ≈ and the underline", hh.includes('≈ <span class="est" title="Estimated from list prices'), hh)
  page.setV({ ...view([]), head: { counts: [], cost: '$1.84', costRole: 'text', budget: '' } })
  page.drawHead()
  check("...Claude Code's own total: plain", !context.document.getElementById('head').innerHTML.includes('≈'))
  const ds = page.seg({ bar: 0.6, tick: 0.8, role: 'amber', tip: '60% · compacts at 80%' })
  check("Details' bar: 110 wide (80 narrow), its tick 12px tall at the point", ds.includes('<svg width="110" height="8"') && ds.includes('<svg width="80" height="8"') && ds.includes('<rect x="87.5" y="-2" width="1" height="12" fill="var(--dim)"/>') && ds.includes('<rect x="63.5" y="-2" width="1" height="12"'), ds)
  check("...its words narrow, and an estimate's", page.seg({ t: '· compacts at 80%', nt: '· at 80%', role: 'faint' }).includes('<span class="w">· compacts at 80%</span><span class="n">· at 80%</span>') && page.seg({ t: '$1.12', est: 'Estimated', role: 'dim' }).includes('≈ <span class="est" title="Estimated">$1.12</span>'))
  check('a nested chat: its bubble; done is dim', dc.includes('stroke="var(--h2)"') && dc.includes('class="nb dr done"'), dc.slice(0, 200))
} catch (err) {
  check(`no crash: ${String(err?.stack ?? err).slice(0, 400)}`, false)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
