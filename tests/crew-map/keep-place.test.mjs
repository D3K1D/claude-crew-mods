// A redraw keeps the card being looked at in place (F6): with chats above it growing (going active), in view or
// above it, the card nearest the middle of the view whose own height didn't change holds still; the focused one's
// card first. The page's own keepPlace, on a pretend layout (cards stacked, each its height).
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
const here = fileURLToPath(new URL('.', import.meta.url))
const src = readFileSync(join(here, '..', '..', 'crew-map', 'web', 'app.js'), 'utf8')
const from = src.indexOf("const ANCHOR = '"), to = src.indexOf('// A band is drawn again only when its part of the view changed.')
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }
check("the page's keepPlace found", from > 0 && to > from)

// A scroller 400 px tall at y 0 holding a list of cards; the list is redrawn with new heights.
let cards = []
const sc = { scrollTop: 0, scrollHeight: 4000, clientHeight: 400, parentElement: null, getBoundingClientRect: () => ({ top: 0, bottom: 400, height: 400 }) }
const topOf = i => cards.slice(0, i).reduce((n, c) => n + c.h, 0) - sc.scrollTop
const el = c => ({ dataset: { card: c.id }, getBoundingClientRect: () => { const i = cards.indexOf(c); const t = topOf(i); return { top: t, bottom: t + c.h, height: c.h } }, closest: () => null })
let focus = null
const box = { parentElement: sc, contains: x => !!x && x !== 'body', querySelectorAll: () => cards.map(c => (c.el ??= el(c))) }
const env = { getComputedStyle: x => ({ overflowY: x === sc ? 'auto' : 'visible' }), innerHeight: 800, document: { get activeElement() { return focus } } }
const keepPlace = new Function('getComputedStyle', 'innerHeight', 'document', `${src.slice(from, to)}; return keepPlace`)(env.getComputedStyle, env.innerHeight, env.document)
const list = hs => hs.map((h, i) => ({ id: `c${i}`, h }))
// Ten cards of 26 px (idle lines) then the rest; c3 and c5 go active (48 px).
const run = (scroll, grow, look, f = null) => {
  cards = list([86, 48, 48, 26, 48, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26])
  sc.scrollTop = scroll
  focus = f ? cards[f].el ?? (cards[f].el = el(cards[f])) : null
  if (focus) focus.closest = () => focus
  const was = cards[look].el?.getBoundingClientRect().top ?? el(cards[look]).getBoundingClientRect().top
  const keep = cards.map(c => c)
  keepPlace(box, () => { cards = keep.map((c, i) => (grow.includes(i) ? Object.assign(c, { h: 48 }) : c)) })
  return el(cards[look]).getBoundingClientRect().top - was
}
// c8 starts at 86+48+48+26+48+26+26+26 = 334; scrolled 150, it is at 184, the view's middle 200.
check('a card mid-view, two chats going active above it, in view: it stays put (QA saw 32 px)', run(150, [3, 5], 8) === 0, String(run(150, [3, 5], 8)))
check('...the two going active above the view: it stays put', run(260, [3, 5], 10) === 0, String(run(260, [3, 5], 10)))
check('...one going active just above it, at the top of the view: it stays put', run(240, [5], 9) === 0, String(run(240, [5], 9)))
check('the focused card holds, wherever it is in view', run(150, [3, 5], 12, 12) === 0)
cards = list([26, 26, 26]); sc.scrollTop = 0
let painted = 0
keepPlace(box, () => painted++)
check('at the top: just drawn (new rows simply show)', painted === 1 && sc.scrollTop === 0)
console.log(fails ? `${fails} FAILED` : 'all passed')
process.exit(fails ? 1 : 0)
