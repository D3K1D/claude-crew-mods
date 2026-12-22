// Claude Crew's page: draws the view the mod sends (over /events), and sends each press back to it
// (/act) as the id the mod gave that button. Scrolling the log, opening a line, the timers and the drag
// line are the page's own; everything else is the mod's.
//
// Only what changed is drawn again: a band whose part of the view is the same is left alone (so hover,
// a selection and a press in it survive), and the log keeps its lines, adding the new ones at the end.
'use strict'
const $ = id => document.getElementById(id)
// Timers: the mod marks "time since" as <kind><ms> and the page counts them up each second.
const elapsed = ms => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`
}
const shortTime = ms => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}`
}
const took = ms => (ms < 1000 ? `${Math.max(1, Math.round(ms))}ms` : ms < 60_000 ? `${(Math.floor(ms / 100) / 10).toFixed(1)}s` : elapsed(ms))
// e, s, t: as the mod writes them; r: a log line still running (shown from its first second).
const since = (f, from) => {
  const ms = Date.now() - from
  return f === 'e' ? elapsed(ms) : f === 's' ? shortTime(ms) : f === 't' ? took(ms) : ms < 1000 ? '' : `● ${took(ms)}`
}
const timer = (f, from) => `<span data-t="${f}${from}">${since(f, from)}</span>`
const escRaw = s =>
  String(s ?? '')
    .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
    .replace(/([est])(\d+)/g, (_, f, n) => timer(f, Number(n)))
// A likely secret comes from the mod between two marks (the same kinds Copy, Download and Save hide).
// Everywhere it is drawn as dots; in the log, an opened line, Asked and Messages, as a masked value
// that a click shows for a few seconds (escS). Its value stays in this page's memory, not in the page.
const SECRET_RE = /([^]*)/g
const MASK = '••••••'
const esc = s => escRaw(String(s ?? '').replace(SECRET_RE, MASK))
const SECRETS = []
const secretId = new Map()
const shownUntil = new Map()
const SHOW_MS = 5000
const escS = s =>
  String(s ?? '')
    .split(SECRET_RE)
    .map((part, i) => {
      if (!(i % 2)) return escRaw(part)
      let id = secretId.get(part)
      if (id === undefined) secretId.set(part, (id = SECRETS.push(part) - 1))
      const shown = (shownUntil.get(id) ?? 0) > Date.now()
      return `<span class="secret${shown ? ' shown' : ''}" data-sec="${id}" role="button" tabindex="0" aria-label="${shown ? 'secret, shown for a few seconds' : 'hidden secret, press to show'}" title="A likely secret, masked. Click to show it for a few seconds.">${shown ? escRaw(part) : MASK}</span>`
    })
    .join('')
// Shown a few seconds, then masked again (every copy of it on the page).
const showSecret = id => {
  shownUntil.set(id, Date.now() + SHOW_MS)
  for (const el of document.querySelectorAll(`.secret[data-sec="${id}"]`)) (el.textContent = SECRETS[id]), el.classList.add('shown'), el.setAttribute('aria-label', 'secret, shown for a few seconds')
  setTimeout(() => {
    if ((shownUntil.get(id) ?? 0) > Date.now()) return
    for (const el of document.querySelectorAll(`.secret[data-sec="${id}"]`)) (el.textContent = MASK), el.classList.remove('shown'), el.setAttribute('aria-label', 'hidden secret, press to show')
  }, SHOW_MS + 50)
}
setInterval(() => {
  for (const el of document.querySelectorAll('[data-t]')) {
    const t = since(el.dataset.t[0], Number(el.dataset.t.slice(1)))
    if (el.textContent !== t) el.textContent = t
  }
  for (const el of document.querySelectorAll('[data-cache]')) {
    const x = cacheChip(JSON.parse(el.dataset.cache))
    if (el.outerHTML !== x) el.outerHTML = x
  }
}, 1000)
const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} },
}
const send = msg => fetch('act', { method: 'POST', body: JSON.stringify(msg) }).catch(() => {})

let V = null
// Disk watch, live: while its fold is open and this page is showing, the page says so every 2 s (the machine's
// one reader runs while any page does). Hidden, closed or folded, it stops saying it, and the reader stops.
const lookDisk = () => { if (V?.disk?.look && foldOpen('disk') && document.visibilityState !== 'hidden') send({ id: V.disk.look }) }
setInterval(lookDisk, 2000)
// (Shown again: live readings start again, so its first seconds again.)
document.addEventListener?.('visibilitychange', () => { if (document.visibilityState !== 'hidden' && foldOpen('disk')) diskLooked(); lookDisk() })
// The drive switcher by keyboard: arrows (and Home, End) move between the tabs; Enter or Space picks one.
document.addEventListener?.('keydown', ev => {
  const t = ev.target?.closest?.('[data-dtab]')
  if (!t) return
  const all = [...t.parentElement.querySelectorAll('[data-dtab]')]
  const i = all.indexOf(t)
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[ev.key]
  if (to === undefined) return
  ev.preventDefault()
  all[(to + all.length) % all.length]?.focus()
})
const opened = new Set()
const ROLE = { text: 'var(--text)', dim: 'var(--dim)', faint: 'var(--faint)', amber: 'var(--amber)', green: 'var(--green)', red: 'var(--red)', brand: 'var(--brand)', line: 'var(--line)', cx: 'var(--cx)', wait: 'var(--wait)' }
const color = role => ROLE[role] ?? (/^h\d+$/.test(role ?? '') ? `var(--${role})` : 'var(--text)')
const SC = { work: 'green', wait: 'dim', you: 'amber', done: 'dim', idle: 'dim' }
// A row's state colour: waiting on its helpers or chats has its own (indigo); a chat not read live is grey.
const stateRole = r => (r.asOf ? 'dim' : r.state === 'wait' && r.helpers ? 'wait' : SC[r.state])

// Pictures: a kind's icon, the little Claude, Codex's terminal.
const icon = (kind, role, size = 15, width = 1.9) => {
  const d = V?.icons?.[kind] ?? V?.icons?.tool ?? ''
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="${color(role)}" stroke-width="${kind === 'think' ? 2.8 : width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${esc(d)}"/></svg>`
}
const sprite = hue => {
  const f = color(hue)
  return `<svg width="17" height="12" viewBox="-8 -11.5 16 12" aria-hidden="true"><rect x="-7" y="-11" width="14" height="8" rx="1.5" fill="${f}"/><rect x="-8" y="-8.5" width="2" height="2" fill="${f}"/><rect x="6" y="-8.5" width="2" height="2" fill="${f}"/><rect x="-4" y="-9" width="2" height="2.6" fill="var(--eye)"/><rect x="2" y="-9" width="2" height="2.6" fill="var(--eye)"/><rect x="-5.5" y="-3" width="1.6" height="2.6" fill="${f}"/><rect x="-2.3" y="-3" width="1.6" height="2.6" fill="${f}"/><rect x="0.7" y="-3" width="1.6" height="2.6" fill="${f}"/><rect x="3.9" y="-3" width="1.6" height="2.6" fill="${f}"/></svg>`
}
const codexIcon = `<svg width="17" height="12" viewBox="0 0 17 12" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="0.75" width="14" height="10.5" rx="2"/><path d="M5 4l2.2 2L5 8M9 8.2h3"/></svg>`
// The page's own buttons: one set of icons, all drawn alike (16-unit strokes, the same size and weight).
const UI = {
  search: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.3 10.3l3.2 3.2',
  settings: 'M8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M3.4 12.6l1.3-1.3M11.3 4.7l1.3-1.3',
  up: 'M8 13V3.5M4 7.5l4-4 4 4',
  down: 'M8 3v9.5M4 8.5l4 4 4-4',
  latest: 'M8 2.5v7.5M4.5 6.5 8 10l3.5-3.5M3.5 13.5h9',
  copy: 'M5.5 5.5h7v8h-7zM3.5 10.5v-8h7',
  download: 'M8 2.5v7M5 7l3 3 3-3M3 11.5v2h10v-2',
  save: 'M3 2.5h8l2 2v9H3zM5.5 2.5v3h4.5v-3M5.5 13.5v-4h5v4',
}
const uiIcon = name => `<svg class="ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${UI[name]}"/></svg>`
// Words for the wide page, and their shorter form when it is narrow (as the design's 450 px board).
const W = (wide, narrow = '') => `<span class="w">${wide}</span>${narrow ? `<span class="n">${narrow}</span>` : ''}`
// An icon button (class ib) shows its label as a tooltip on hover.
// (fk: a key that keeps the keyboard focus on it while the view redraws.)
const btn = (act, inner, cls = '', label = '', fk = '') =>
  act ? `<button class="nb ${cls}" data-act="${esc(act)}"${fk ? ` data-fk="${esc(fk)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}${label && /\bib\b/.test(cls) ? ` data-tip="${esc(label)}"` : ''}>${inner}</button>` : `<span class="${cls}">${inner}</span>`

// 1 · Header
const drawHead = () => {
  const h = V.head
  $('head').innerHTML = [
    `<span class="brand">✻${W(' Claude Crew')}</span>`,
    ...h.counts.map(([t, role, b]) => {
      const m = t.match(/^(\S+ \S+)(.*)$/)
      const words = t.startsWith('·') ? W(esc(t)) : m ? `${esc(m[1])}${W(esc(m[2]))}` : esc(t)
      return `<span style="color:${color(role)};font-weight:${b ? 700 : 400}">${words}</span>`
    }),
    `<span class="grow"></span>`,
    // (Wide only: what each chat cost, on hover, when nested chats are in the total.)
    h.cost
      ? h.costEst
        ? `<span style="color:${color(h.costRole)}">${estAmt(h.cost, h.costTitle && !$('app').classList.contains('narrow') ? `${h.costEst}. ${h.costTitle}` : h.costEst)}</span>`
        : `<span style="color:${color(h.costRole)}"${h.costTitle && !$('app').classList.contains('narrow') ? ` title="${esc(h.costTitle)}"` : ''}>${esc(h.cost)}</span>`
      : '',
    h.budget ? `<span class="dim">${W(esc(h.budget), esc(h.budget.replace(/^of /, '/ ')))}</span>` : '',
    V.v ? `<span class="faint" title="Claude Crew version">v${esc(V.v)}</span>` : '',
  ].join('')
}

// The account's usage limits, on a line of their own under the header (only when Claude Code reports them): each its
// name, a bar, the percent (amber and bold from 80%, red from 95%) and, wide, when it resets.
const limitsHtml = list =>
  (list ?? [])
    .map(l => {
      const fill = l.role ? color(l.role) : 'var(--dim)'
      const bar = w => `<svg width="${w}" height="5" viewBox="0 0 ${w} 5" aria-hidden="true"><rect width="${w}" height="5" rx="2.5" fill="var(--line)"/><rect width="${Math.max(3, Math.round((w * Math.min(100, l.pct)) / 100))}" height="5" rx="2.5" fill="${fill}"/></svg>`
      return `<span class="lim" title="${esc(l.title)}"><span class="faint">${W(esc(l.name), esc(l.short))}</span>${W(bar(40), bar(28))}<span style="color:${l.role ? fill : 'var(--text)'}${l.role ? ';font-weight:700' : ''}">${esc(l.pct)}%</span>${l.reset ? `<span class="faint w">· resets ${esc(l.reset)}</span>` : ''}</span>`
    })
    .join('')
const drawLimits = () => {
  $('limits').innerHTML = limitsHtml(V.limits)
}
// A number Crew works out (from list prices, or a guess) rather than reads from Claude Code: "≈" before it, a dotted underline, what it's based on.
const EST = 'Estimated from list prices: the tokens Claude Code reports, at API prices'
const estAmt = (text, title = EST) => esc(text).replace(/\$[\d,]+(?:\.\d+)?[kMB]?/g, m => `≈ <span class="est"${title ? ` title="${esc(title)}"` : ''}>${m}</span>`)
// A Claude's prompt cache once its turn is over (or it needs you): warm, counting down in whole minutes; cold, what
// the next message costs (an estimate). Its time is a guess ("≈") only on an engine that doesn't report it.
const CACHE_ICON = { warm: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM8 5v3.2l2 1.3', cold: 'M8 2v12M3 5l10 6M13 5L3 11' }
const cacheChip = k => {
  if (!k) return ''
  const left = k.exp - Date.now()
  const warm = left > 0
  // Whole minutes left, rounded down (never more time than there is); the last one "< 1".
  const m = Math.floor(left / 60_000)
  const mins = m < 1 ? '< 1 min' : `${m} min`
  const g = k.guess ? '≈ ' : ''
  const ico = `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${warm ? CACHE_ICON.warm : CACHE_ICON.cold}"/></svg>`
  const words = warm ? W(`cache warm · ${g}${esc(mins)}`, `warm ${g}${m < 1 ? '&lt; 1m' : `${m}m`}`) : W(`cache cold · next ${estAmt(k.next, '')}`, `cold · ${estAmt(k.next, '')}`)
  const title = warm
    ? `Cache warm: ${m < 1 ? 'a message within the next minute' : `the next message within ${mins}`} reads the context from the cache.${k.guess ? ' (Guessed from its last request: this Claude Code does not report it.)' : ''}`
    : 'Cache cold: the next message re-reads the context. Estimated from its size at list prices.'
  return `<span class="cache ${warm ? 'dim' : 'text'}" data-cache="${esc(JSON.stringify(k))}" title="${esc(title)}">${ico}${words}</span>`
}

// 2 · The Claudes
// How full its context is, in a slot of its own so the bars line up (empty when not known).
// Where auto-compaction runs (a chat's own Claude): a tick there, the fill amber from 60% of it and red from 85%.
const ctxBar = (pct, r = {}) => {
  if (typeof pct !== 'number') return ''
  if (pct < 0) return '<span class="ctx"></span>'
  const cpt = r.cpt
  const fill = cpt ? (pct >= cpt * 0.85 ? 'var(--red)' : pct >= cpt * 0.6 ? 'var(--amber)' : 'var(--dim)') : pct >= 85 ? 'var(--red)' : pct >= 60 ? 'var(--amber)' : 'var(--dim)'
  const tip = cpt ? `${pct}% · compacts at ${cpt}%` : r.cptOff ? `${pct}% · auto-compact off` : `Context ${pct}% full${pct >= 85 ? ', compacts soon' : ''}`
  const tick = cpt ? `<rect x="${Math.min(23, (24 * cpt) / 100 - 0.5)}" y="-2" width="1" height="10" fill="var(--dim)"/>` : ''
  return `<span class="ctx" title="${esc(tip)}"><svg width="24" height="6" viewBox="0 0 24 6" overflow="visible" aria-hidden="true"><rect width="24" height="6" rx="3" fill="var(--line)"/><rect width="${Math.max(3, Math.round((24 * pct) / 100))}" height="6" rx="3" fill="${fill}"/>${tick}</svg></span>`
}
// A card whose words are cut opens to show them all (a click anywhere but its buttons; again folds it). Which are
// open is kept while the page is (several at once), not across a reload. "›" marks one that can open, "▾" an open one.
const openCards = new Set()
// What an opened card had cut when it was opened (its object, its step): only those come whole below it,
// so words that fit are not said twice. Measured again after each draw, as the width or the words change.
const openCuts = new Map()
const cutOf = el => ({ obj: [...el.querySelectorAll('.obj')].some(x => x.scrollWidth > x.clientWidth + 1), stp: [...el.querySelectorAll('.stp')].some(x => x.scrollWidth > x.clientWidth + 1) })
const cardMark = id => `<span class="cmark" aria-hidden="true">${openCards.has(id) ? '▾' : '›'}</span>`
const markCards = () => {
  for (const el of $('crew').querySelectorAll('[data-card]')) {
    const open = openCards.has(el.dataset.card)
    const was = cutOf(el)
    if (open) {
      openCuts.set(el.dataset.card, was)
      for (const [cls, on] of [['xobj', was.obj], ['xstp', was.stp]]) for (const x of el.querySelectorAll(`.${cls}`)) x.hidden = !on
    }
    const cut = !open && (was.obj || was.stp)
    el.classList.toggle('can', open || cut)
    if ((open || cut) && !el.dataset.asof) el.title = open ? 'Click to fold' : 'Click to show all'
    // Words cut to a few letters ('Working in i…') go whole: the › still opens them. (Measured with the › in.)
    for (const x of el.querySelectorAll('.obj')) x.style.visibility = x.scrollWidth > x.clientWidth + 1 && x.clientWidth < 48 ? 'hidden' : ''
  }
}
// (pc: another project's card, in that project's colour: its outline, a light tint of it for a fill, always at its depth.)
const FLAG_DID = { reminded: 'Reminded', compacted: 'Compacted' }
const flagIcon = (f, id) => {
  const tip = `Instructions may be stale${FLAG_DID[f] ? `\n${FLAG_DID[f]}` : ''}`
  return `<button class="nb flag fix" data-flag="1" data-fk="flag-${esc(id)}" data-tip="${esc(tip)}" aria-label="${esc(tip.replace('\n', '. '))}">⚑</button>`
}
const card = (r, pc = '') => {
  // A nested chat not read live: its state dim, "as of 13:09" faint, and a tooltip saying why.
  const sc = stateRole(r)
  const lead = r.state === 'done' ? `<span class="dot" style="background:${color(r.hue)}"></span>` : r.name === 'Codex' && r.hue === 'cx' ? codexIcon : sprite(r.hue)
  const details = btn(r.details, r.focused ? 'Hide' : 'Details', `u fix${r.focused ? ' text' : ''}`, `${r.focused ? 'Hide' : 'Show'} ${r.name}'s details`, `det-${r.id}`)
  const l1 = `<div class="l1">${lead}${r.chat ? bubble(r.hue) : ''}<span class="fix pname ${r.state === 'done' ? 'dim' : 'text'}"${r.title || String(r.name ?? '').length > 14 ? ` title="${esc(r.title || r.name)}"` : ''}>${esc(r.name)}</span>${r.demo ? '<span class="dtag" title="A pretend Claude of the demo">demo</span>' : ''}${icon(r.kind, sc)}<span class="status" style="color:${color(sc)}">${esc(r.status)}</span><span class="cut obj ${r.asOf ? 'faint' : r.state === 'done' ? 'dim' : 'text'}">${r.state === 'done' && /^\$[\d.,]+[kMB]?$/.test(r.object ?? '') ? estAmt(r.object) : /^last active .+ ago$/.test(r.object ?? '') ? W(esc(r.object), esc(r.object.slice(12))) : esc(r.object)}</span>${cardMark(r.id)}${r.state === 'done' ? '' : ctxBar(r.ctx, r)}<span class="time${r.state === 'you' ? ' amber' : ''}">${esc(r.time)}</span></div>`
  const open = openCards.has(r.id)
  const cuts = openCuts.get(r.id) ?? { obj: true, stp: true }
  const whole = (t, cls) => (open && cuts[cls === 'xobj' ? 'obj' : 'stp'] && String(t ?? '').trim() ? `<div class="${cls}">${esc(String(t).trim())}</div>` : '')
  let more = whole(r.object, 'xobj')
  if (r.state === 'you') more += `<div class="ask">${esc(r.ask)}</div><div class="l2"><span class="cut stp dim">${esc(r.where)}</span>${cacheChip(r.cache)}${r.flag ? flagIcon(r.flag, r.id) : ''}${details}</div>${whole(r.where, 'xstp')}`
  else if (r.state !== 'done') {
    // A pip per step, up to 15 (none above): done filled, the one on now ringed. They never shrink: the
    // step's name cuts first, "Step n of m" never; only if even that doesn't fit do the pips go (see fitPips).
    const pips =
      r.total && r.total <= 15
        ? `<span class="pips">${Array.from({ length: r.total }, (_, k) => `<span class="pip" style="${k < r.done ? `background:${color(sc)};` : ''}${k <= r.done ? `border-color:${color(sc)}` : ''}"></span>`).join('')}</span>`
        : ''
    const tone = r.stuck ? 'amber' : 'dim'
    const step = r.stuck ? null : String(r.progress).match(/^(Step \S+ of \S+)(.*)$/)
    const words = step ? `<span class="fix ${tone}">${esc(step[1])}</span><span class="cut stp ${tone}">${esc(step[2])}</span>` : `<span class="cut stp ${tone}">${esc(r.progress)}</span>`
    more += `<div class="l2">${pips}${words}${r.model ? `<span class="fix faint w">${esc(r.model)}</span>` : ''}${cacheChip(r.cache)}${r.flag ? flagIcon(r.flag, r.id) : ''}${details}</div>${whole(step ? step[2].replace(/^\s*·\s*/, '') : r.progress, 'xstp')}`
  }
  const indent = r.state === 'you' ? 0 : Math.min(3, r.depth) * 20
  return `<div class="card ${r.state === 'you' ? 'you' : ''} ${r.state === 'done' ? 'done' : ''} ${r.focused ? 'open' : ''}${openCards.has(r.id) ? ' exp' : ''}${pc ? ' pcard' : ''}" data-card="${esc(r.id)}"${r.asOf ? ' data-asof="1"' : ''} style="${pc ? `--pc:var(--${pc});--d:${Math.min(3, r.depth)}` : `margin-left:${indent}px`}"${r.asOf ? ` title="Not read live. Shown as of ${esc(r.asOf)}; it updates the next time Claude checks."` : ''}>${l1}${more}</div>`
}
const drawCrew = () => {
  const rc = V.recap
  const recap = !rc
    ? ''
    : rc.full
      ? `<div class="recap"><div class="l1">${icon('done', 'green', 15, 2)}<span class="fix b">${esc(rc.title)}</span><span class="cut dim">${esc(rc.goal)}</span><span class="time">${esc(rc.ago)}</span></div>${rc.facts.map(([k, v, role, est]) => `<div class="fact"><span>${esc(k)}</span><span class="cut" style="color:${color(role)}">${est ? estAmt(v, est) : esc(v)}</span></div>`).join('')}</div>`
      : `<div class="recap"><span class="dim">${esc(rc.title)}</span></div>${rc.demo ? `<div style="padding-left:12px">${btn(rc.demo, '▶ Try a pretend session', 'u')}</div>` : ''}`
  keepPlace($('crew'), () => keepFocus($('crew'), () => {
    $('crew').innerHTML = repoCard(V.git) + crewRows(V.rows, V.project ?? [], V.projectOlder) + recap + othersHtml(V.others ?? []) + diskHtml(V.disk)
    fitDisk($('crew').querySelector('.dhead'))
  }))
  fitPips()
  markCards()
}
// A chat's bubble (the log's chat mark): on a chat's card after its sprite, and in an idle chat's row.
const BUBBLE = 'M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z'
const bubble = role => `<svg class="bub" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="${color(role)}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${BUBBLE}"/></svg>`
// An idle chat in this project: a compact one-line row (its dim bubble, name, "Idle", where it works, Details, when).
const idleLine = (r, obj = '') =>
  `<div class="pidle${openCards.has(r.id) ? ' exp' : ''}" data-card="${esc(r.id)}"><span class="bslot">${bubble('dim')}</span><span class="pname dim" title="${esc(r.title)}">${esc(r.name)}</span><span class="dim fix">Idle</span><span class="cut obj faint">${obj || (/^Step /.test(r.progress ?? '') ? '' : esc(r.progress ?? ''))}</span>${cardMark(r.id)}${btn(r.details, r.focused ? 'Hide' : 'Details', `u fix small${r.focused ? ' text' : ''}`, `${r.focused ? 'Hide' : 'Show'} ${r.title}'s details`, `det-${r.id}`)}<span class="time">${esc(r.ago ?? '')}</span>${openCards.has(r.id) && (openCuts.get(r.id)?.obj ?? true) && !/^Step /.test(r.progress ?? '') && String(r.progress ?? '').trim() ? `<div class="xobj">${esc(String(r.progress).trim())}</div>` : ''}</div>`
// Many chats: an idle chat is one compact line (nested ones too, at their indent); chats not called to for 24 hours
// fold into one "N older chats" row per group (the chat that started them, or this project), last in the
// group, opened and folded by a click and remembered in this browser. Anything at work, waiting, needing you
// or called to in the last 24 hours always shows, and so does an older chat with one of those under it.
const DAY = 86_400_000
const agoShort = ms => { const m = Math.max(1, Math.floor(ms / 60_000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d` }
const idleChat = r => r.chat && (r.state === 'idle' || r.state === 'done')
const olderChat = r => idleChat(r) && r.at > 0 && Date.now() - r.at > DAY
const foldOpen = g => store.get(`crew.fold.${g}`) === 'open'
const FOLD_ICON = 'M6.5 2.5h11v7h-2M2.5 6.5h11v7h-6l-3 2v-2h-2z'
// A nested chat, idle: as a project chat's idle line, with when it was last active.
// (Where it works in the middle, as a project chat's; when, once, at the right.)
const idleNested = (r, indent) => {
  const a = r.at ? agoShort(Date.now() - r.at) : ''
  return `<div style="margin-left:${indent}px">${idleLine({ ...r, title: r.title || r.name, progress: r.place ?? '', ago: a })}</div>`
}
// (`all`, this project's: every older chat counted, though only the newest come; Load older brings 30 more.)
const foldRow = (g, older, indent, all) => {
  const open = foldOpen(g)
  const agos = all ? [Date.now() - all.newest, Date.now() - all.oldest] : older.map(r => Date.now() - r.at)
  const lo = agoShort(Math.min(...agos))
  const hi = agoShort(Math.max(...agos))
  const range = lo === hi ? `${lo} ago` : `${lo}–${hi} ago`
  const n = all?.n ?? older.length
  const left = n - older.length
  const more = open && all?.more && left > 0 ? `<div class="older fmore" style="margin-left:${indent}px">${btn(all.more, W(`Load ${Math.min(30, left)} older`, `${Math.min(30, left)} older`), 'u text', '', `fmore-${g}`)}<span class="cut faint">${W(`${left} more`, `${left} more`)}</span></div>` : ''
  const head = `<button class="foldrow" data-fold="${esc(g)}" data-fk="fold-${esc(g)}" aria-expanded="${open}" style="margin-left:${indent}px;width:calc(100% - ${indent}px)"><span class="fa dim">${open ? '▾' : '▸'}</span><svg width="16" height="12" viewBox="0 0 20 16" fill="none" stroke="var(--dim)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0"><path d="${FOLD_ICON}"/></svg><span class="fix">${n} older chat${n === 1 ? '' : 's'}</span><span class="cut faint">${W(`· last active ${range}`, `· ${range}`)}</span><span class="fix dim small u">${open ? 'hide' : 'show'}</span></button>`
  // Opened: newest first, a chat's own chats under it, one step in.
  const ids = new Set(older.map(r => r.id.slice(5)))
  const tree = (parent, step) => older.filter(r => (parent ? r.group === parent : !ids.has(r.group))).sort((x, y) => y.at - x.at).flatMap(r => [idleNested(r, indent + step * 20), ...tree(r.id.slice(5), step + 1)])
  return head + (open ? tree('', 0).join('') : '') + more
}
const crewRows = (rows, project, projectOlder) => {
  // This chat's crew: its Claudes, then the chats it started (each a chat's card, its helpers after it).
  const chatOf = r => (/^chat-/.test(r.id) ? r.id.slice(5).split('~')[0] : '')
  const heads = new Map(rows.filter(r => r.chat).map(r => [chatOf(r), r]))
  const kids = new Map()
  for (const [id, r] of heads) if (r.group) kids.set(r.group, [...(kids.get(r.group) ?? []), id])
  const shows = new Map()
  const showing = id => {
    if (!shows.has(id)) shows.set(id, !olderChat(heads.get(id)) || (kids.get(id) ?? []).some(showing))
    return shows.get(id)
  }
  // A folded chat goes in the fold of the group its topmost folded chat is in.
  const foldOf = id => { let g = heads.get(id).group; while (heads.has(g) && !showing(g)) g = heads.get(g).group; return g ?? '' }
  const ancestors = id => { const out = []; for (let g = heads.get(id)?.group; g && !out.includes(g); g = heads.get(g)?.group) out.push(g); return out }
  const out = []
  const folds = new Map()
  for (const r of rows) {
    const c = chatOf(r)
    const head = c ? heads.get(c) : undefined
    if (!head) { out.push({ html: card(r) }); continue }
    if (!showing(c)) {
      if (r === head) {
        const g = foldOf(c)
        const f = folds.get(g) ?? { older: [], at: out.length, indent: Math.min(3, head.depth) * 20 }
        f.older.push(head)
        folds.set(g, f)
      }
      continue
    }
    const owners = [c, ...ancestors(c)]
    if (r === head) out.push({ html: idleChat(r) && !r.asOf ? idleNested(r, Math.min(3, r.depth) * 20) : card(r), owners })
    // (An idle chat's helpers are done: only in its Details.)
    else if (!(idleChat(head) && !head.asOf && (r.state === 'done' || r.state === 'idle'))) out.push({ html: card(r), owners })
  }
  // Each fold last in its group: after the last row of that group's chats still shown.
  const at = [...folds].map(([g, f]) => {
    let pos = f.at
    out.forEach((x, i) => { if (x.owners?.includes(g) || (x.owners && !heads.has(g) && i >= f.at)) pos = Math.max(pos, i + 1) })
    return { g, f, pos }
  })
  for (const { g, f, pos } of at.sort((x, y) => y.pos - x.pos)) out.splice(pos, 0, { html: foldRow(g, f.older, f.indent) })
  // The other chats in this project: at work as cards, idle as one line, the older ones folded at the end.
  const pOld = project.filter(r => r.idle && r.at > 0 && Date.now() - r.at > DAY)
  const pRows = project.filter(r => !pOld.includes(r)).map(r => (r.idle ? idleLine(r) : card({ ...r, depth: 0 })))
  return out.map(x => x.html).join('') + pRows.join('') + (pOld.length || projectOlder?.n ? foldRow('project', pOld.map(r => ({ ...r, depth: 0 })), 0, projectOlder) : '')
}
// Other projects: one fold, last in the crew (closed until opened; remembered in this browser), then a fold per
// project (open until closed): its name and "Open this project ↗" in its colour, then its chats at work, as cards.
// A project with none at work for a minute is Finished (how long ago after it), below the others for 10 minutes,
// its fold closed unless opened here, its chats then as idle lines. The counts are the active ones'.
// (A project's fold: open unless closed here; a finished one's closed unless opened here.)
const pShut = (key, finished) => { const v = store.get(`crew.fold.op.${key}`); return finished ? v !== 'open' : v === 'shut' }
const othersHtml = list => {
  if (!list.length) return ''
  const open = foldOpen('others')
  const active = list.filter(p => !p.finished)
  const rows = active.flatMap(p => p.rows)
  const you = rows.filter(r => r.state === 'you').length
  const work = rows.filter(r => r.state === 'work').length
  const n = active.length
  const parts =
    (n ? `<span class="dim">${W(`· ${n} with active chats`, `· ${n}`)}</span>` : '') +
    (you ? `<span class="dim"> · </span><b class="amber">${W(`⏸ ${you} needs you`, `⏸ ${you}`)}</b>` : '') +
    (work ? `<span class="green"> · ${W(`● ${work} working`, `● ${work}`)}</span>` : '')
  const head = `<button class="foldrow" data-fold="others" data-fk="fold-others" aria-expanded="${open}"><span class="fa dim">${open ? '▾' : '▸'}</span><span class="fix">Other projects</span><span class="cut">${parts}</span><span class="fix dim small u">${open ? 'hide' : 'show'}</span></button>`
  if (!open) return head
  return (
    head +
    list
      .map(p => {
        const shut = pShut(p.key, !!p.finished)
        const fin = p.finished ? `<span class="dim cut pfin">Finished</span><span class="time">${agoShort(Date.now() - p.finished)}</span>` : ''
        const sub = `<div class="pfold${p.finished ? ' calm' : ''}" style="--pc:var(--${esc(p.pc)})"><button class="pfoldb" data-pfold="${esc(p.key)}"${p.finished ? ' data-pfin="1"' : ''} data-fk="pfold-${esc(p.key)}" aria-expanded="${!shut}"><span class="fa">${shut ? '▸' : '▾'}</span><span class="pnm" title="${esc(p.root)}">${esc(p.name)}</span>${fin}</button>${btn(p.open, W('Open this project ↗', 'Open ↗'), 'u plink fix', `Open ${p.name}`, `open-${p.key}`)}</div>`
        const ago = r => (r.ago ? W(`last active ${esc(r.ago)} ago`, `${esc(r.ago)} ago`) : '')
        return sub + (shut ? '' : p.rows.map(r => (p.finished ? `<div class="pidl" style="--d:${Math.min(3, r.depth) + 1}">${idleLine({ ...r, title: r.title || r.name }, ago(r))}</div>` : card(r, p.pc))).join(''))
      })
      .join('')
  )
}
// Disk watch: a fold last in the crew (its border amber while writing is heavy): the drive, its health (or
// why there is none) and the speeds; opened, the drive, its numbers, the last hour's speeds as bars, the
// top writers started by Claude, and the log. Opening it asks for a sample now.
const DRIVE_ICON = 'M2 9.5h12v3.5H2zM2 9.5L4 3h8l2 6.5M11.5 11.2h.01'
const hhmm = ms => new Date(ms).toTimeString().slice(0, 5)
const dayWord = ms => (new Date(ms).toDateString() === new Date().toDateString() ? 'today' : new Date(ms).toLocaleDateString('en-US', { weekday: 'short' }))
// The drive picked in the fold (remembered in this browser); when the fold opened (or the page showed again), for
// its first seconds: live readings take two of them, 2.5 s apart; after 10 s with none, "live not available".
const DPICK = 'crew.disk.pick'
const HEALTH_C = { ok: 'green', warn: 'amber', bad: 'red' }
let diskOpenedAt = 0
let diskFirstTimer = 0
const diskLooked = () => {
  diskOpenedAt = Date.now()
  clearTimeout(diskFirstTimer)
  diskFirstTimer = setTimeout(() => { if (V && foldOpen('disk')) drawCrew() }, 10_200)
}
const mbs = v => (v === '' || v === undefined ? '…' : `${v} MB/s`)
// The folded row's marks fitted to its width (measured): at most 6 (5 with more than 6 drives), 3 narrow (2 with more
// than 3), then as many as fit, "+N" for the rest. Plain-health marks go first, from the end; then " MB/s", then
// "show/hide"; a mark saying Warning, Failing or ⚠ only after all of those.
const diskHideOrder = ps => [...ps.keys()].sort((a, b) => ps[a] - ps[b] || b - a)
const fitDisk = head => {
  const box = head?.querySelector('.dmarks')
  if (!box) return
  const marks = [...box.querySelectorAll('.dmk')]
  const more = box.querySelector('.dmore')
  head.classList.remove('nounit', 'noshow')
  for (const m of marks) m.hidden = false
  const narrow = $('app').classList.contains('narrow') || (typeof innerWidth === 'number' && innerWidth < 544) || (head.getBoundingClientRect?.().width || 999) < 500
  const max = narrow ? (marks.length > 3 ? 2 : 3) : marks.length > 6 ? 5 : 6
  const order = diskHideOrder(marks.map(m => Number(m.dataset.p) || 0))
  let k = 0
  const hideNext = () => {
    marks[order[k++]].hidden = true
    if (more) more.textContent = `+${k}`
  }
  if (more) more.textContent = ''
  while (marks.length - k > max) hideNext()
  const over = () => box.scrollWidth > box.clientWidth + 0.5 || head.scrollWidth > head.clientWidth + 0.5
  for (let i = 0; i < 40 && over(); i++) {
    if (k < order.length && !(Number(marks[order[k]].dataset.p) > 0)) hideNext()
    else if (!head.classList.contains('nounit')) head.classList.add('nounit')
    else if (!head.classList.contains('noshow')) head.classList.add('noshow')
    else if (k < order.length - 1) hideNext()
    else break
  }
}
const diskHtml = d => {
  if (!d) return ''
  const open = foldOpen('disk')
  const live = d.live
  // The drives now: the sampler's, less one pulled out since (live no longer reads it), and one plugged in since.
  const liveKeys = live ? new Set(live.drives.map(x => x.key)) : null
  const known = liveKeys ? d.drives.filter(x => liveKeys.has(x.key)) : d.drives
  const added = live ? live.drives.filter(x => !d.drives.some(y => y.key === x.key)).map(x => ({ key: x.key, name: x.name || 'Drive', model: '', size: '', conn: '', bars: [], r: '', w: '', wear: '', written: '', temp: '' })) : []
  const drives = [...known, ...added]
  const heavy = drives.some(x => x.heavy)
  // Folded: one mark per drive, its health (% or ✓ green, Warning amber, Failing red, none unknown); a drive writing
  // heavily amber with ⚠. As many as fit, then +N (fitDisk, after drawing). Right: the last 5-minute reading, all
  // drives together. (A mark that says Warning, Failing or ⚠ is the last thing to go.)
  const marks = drives.map(x => {
    const v = x.heavy ? '⚠' : x.hc === 'ok' ? (/%$/.test(x.health) ? x.health : '✓') : x.health || ''
    const vc = x.heavy ? 'amber b' : `${HEALTH_C[x.hc] ?? ''}${x.hc && x.hc !== 'ok' ? ' b' : ''}`
    return `<span class="dmk" data-p="${x.heavy || x.hc === 'warn' || x.hc === 'bad' ? 1 : 0}"><span class="cut${x.heavy ? ' amber b' : ''}">${esc(x.name)}</span>${v ? `<span class="${vc}">${esc(v)}</span>` : ''}</span>`
  }).join('')
  const speed = !d.sum
    ? `<span class="faint fix small">${W('R … · W …', 'R … W …')}<span class="dunit"> MB/s</span></span>`
    : `<span class="fix small"><span class="dim">${W(`R ${esc(d.sum.r)} · W `, `R ${esc(d.sum.r)} W `)}</span><span class="${heavy ? 'amber b' : 'dim'}">${esc(d.sum.w)}</span><span class="dim dunit"> MB/s</span></span>`
  const head = `<button class="dhead" data-fold="disk" data-fk="fold-disk" aria-expanded="${open}"><span class="fa dim">${open ? '▾' : '▸'}</span><svg width="16" height="14" viewBox="0 0 16 16" fill="none" stroke="var(--dim)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0"><path d="${DRIVE_ICON}"/></svg><span class="fix">${W('Disk watch', 'Disk')}</span><span class="dmarks">${marks}<span class="dim fix dmore"></span></span>${speed}<span class="fix dim small u dshow">${open ? 'hide' : 'show'}</span></button>`
  if (!open) return `<div class="dfold${heavy ? ' heavy' : ''}">${head}</div>`
  if (!diskOpenedAt) diskLooked()
  // Live, first seconds (○ …), or not available (◷: the last 5-minute numbers, grey, no Busy).
  const state = live ? 'live' : Date.now() - diskOpenedAt < 10_000 ? 'first' : 'na'
  const icon = `<span class="dli ${state}" title="${state === 'na' ? 'Last 5 minutes' : 'Live'}">${state === 'first' ? '○' : state === 'na' ? '◷' : '●'}</span>`
  const picked = store.get(DPICK)
  const x = drives.find(y => y.key === picked) ?? drives.find(y => y.system) ?? drives[0]
  if (!x) return `<div class="dfold open${heavy ? ' heavy' : ''}">${head}</div>`
  const lv = k => live?.drives.find(y => y.key === k)
  const busyOf = k => (state === 'na' ? '' : state === 'first' || !lv(k) ? '…' : lv(k).busy === undefined ? '' : `${Math.round(lv(k).busy)}%`)
  // 1. The switcher: a tab per drive with its live Busy %; arrows move, Enter or Space picks.
  const tabs = drives.length < 2 ? '' : `<div class="dtabs" role="tablist" aria-label="Drives">${drives.map(t => { const on = t === x; const b = busyOf(t.key); const hot = Number.parseFloat(b) >= 10; const hc = t.hc === 'warn' || t.hc === 'bad' ? HEALTH_C[t.hc] : ''; return `<button class="dtab${on ? ' on' : ''}${t.heavy ? ' heavy' : ''}${hc ? ` ${hc}` : ''}" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-dtab="${esc(t.key)}" data-fk="dtab-${esc(t.key)}" title="${esc([t.model, t.size, t.conn, t.health].filter(Boolean).join(' · '))}">${t.heavy ? '<b class="amber">⚠</b>' : ''}<span class="cut">${esc(t.name)}</span><span class="dtb${hot ? ' hot' : ''}">${b}</span></button>` }).join('')}</div>`
  // 2. The picked drive: live (Busy, Read, Write), what it is, its health as far as it is known, its last hour.
  const l = lv(x.key)
  const busy = state === 'live' && l?.busy !== undefined ? l.busy : undefined
  const hasBusy = state === 'first' || busy !== undefined
  const num = state === 'live' ? '' : state === 'first' ? ' faint' : ' dim'
  const rv = state === 'live' ? mbs(l?.r) : state === 'first' ? '…' : mbs(x.r)
  const wv = state === 'live' ? mbs(l?.w) : state === 'first' ? '…' : mbs(x.w)
  const liveRow = `<div class="dlive">${hasBusy ? `<span class="dbusy">${icon}<span class="dim">Busy</span><span class="dbb"><span style="width:${busy === undefined ? 0 : Math.max(0, Math.min(100, busy))}%" class="${x.heavy ? 'amber' : ''}"></span></span><b class="dnum4${num}">${busy === undefined ? '…' : `${Math.round(busy)}%`}</b></span>` : icon}<span class="drw"><span><span class="dim">Read</span><b class="dnum${num}">${rv}</b></span><span><span class="dim">Write</span><b class="dnum${x.heavy && state !== 'na' ? ' amber' : num}">${wv}</b></span></span></div>`
  const stat = (k, v, c = '') => (v ? `<span class="dst"><span class="faint small">${k}</span><span class="${c}">${esc(v)}</span></span>` : '')
  const what = `<div class="dwhat"><div class="drow">${drives.length < 2 ? `<b class="fix">${esc(x.name)}</b>` : ''}${x.model ? `<b class="cut">${esc(x.model)}</b>` : ''}${x.size ? `<span class="dim fix">${esc(x.size)}</span>` : ''}${x.conn ? `<span class="dchip">${esc(x.conn)}</span>` : ''}</div>${[stat('Health', x.health, `${HEALTH_C[x.hc] ?? ''} b`), stat('Wear', x.wear), stat('Written', x.written), stat('Temp', x.temp)].join('') ? `<div class="dstats">${stat('Health', x.health, `${HEALTH_C[x.hc] ?? ''} b`)}${stat('Wear', x.wear)}${stat('Written', x.written)}${stat('Temp', x.temp)}</div>` : ''}</div>`
  const graph = (label, k, peak) => {
    const vals = x.bars.map(b => b[k])
    const max = Math.max(4, ...vals)
    const pad = Array.from({ length: Math.max(0, 12 - x.bars.length) }, () => '<span class="dbar none"></span>').join('')
    const bars = pad + x.bars.map(b => `<span class="dbar${k === 2 && x.heavy && b[2] >= d.heavyAt ? ' heavy' : ''}" style="height:${Math.max(2, Math.round((b[k] / max) * 32))}px" title="${Math.max(0, Math.round((Date.now() - b[0]) / 60000))} min ago · ${b[k]} MB/s"></span>`).join('')
    const empty = x.bars.length > 1 ? '' : `<div class="dempty faint small">Next reading in ${d.nextAt ? Math.max(1, Math.ceil((d.nextAt - Date.now()) / 60_000)) : 5} min</div>`
    return `<div class="dgraph"><div class="drow small"><span class="dim">${label}</span><span class="grow"></span>${x.bars.length > 1 && peak ? `<span class="faint">peak ${esc(peak)}</span>` : ''}</div><div class="dbars">${bars}${empty}</div><div class="dax faint"><span>60 min ago</span><span>now</span></div></div>`
  }
  const box = `<div class="dbox" role="tabpanel">${liveRow}${what}<div class="dgraphs">${graph('Read', 1, x.peakR)}${graph('Write', 2, x.peakW)}</div></div>`
  // 3. Claude, the whole computer: its total, then the busiest programs it started (copies counted), each with the
  // chat that started it. (Not live: the last 5-minute writers, grey.)
  const progs = state === 'live' ? live.progs : state === 'na' ? d.writers5.map(w => ({ name: w.name, n: w.n, r: '', w: w.w })) : []
  const cr = state === 'live' ? mbs(live.claude?.r) : state === 'first' ? '…' : '—'
  const cw = state === 'live' ? mbs(live.claude?.w) : state === 'first' ? '…' : d.claude5 ? mbs(d.claude5) : '—'
  const claude = !d.procs
    ? ''
    : `<div class="dclaude"><div class="dcol faint"><span class="grow"></span><span class="dc">Read</span><span class="dc">Write</span></div><div class="dcr">${icon}${sprite('h0')}<b class="grow">Claude</b><b class="dc${num}">${cr}</b><b class="dc${num}">${cw}</b></div>${progs.map(w => `<div class="dpr"><span class="dpn"><span class="cut">${esc(w.name)}</span>${w.n > 1 ? `<span class="dim fix">×${w.n}</span>` : ''}</span><span class="dwho grow">${w.hue ? sprite(w.hue) : ''}${w.nested ? bubble(w.hue) : ''}${w.who ? `<span class="dim cut w">${esc(w.who)}</span>` : ''}</span><span class="dc${num}">${w.r === '' ? '—' : mbs(w.r)}</span><span class="dc${num}">${mbs(w.w)}</span></div>`).join('')}</div>`
  // 4. The log: the last hour's lines; heavy writing in amber, with ⚠.
  const log = d.log.length
    ? `<div class="dlogs"><div class="dim b small">Log</div>${d.log.map(g => { const i = g.t.indexOf(' · '); return `<div class="dlog small"><span class="faint fix">${esc(g.time)} · </span>${g.heavy ? `<b class="amber fix">⚠ ${esc(i < 0 ? g.t : g.t.slice(0, i))}</b><span class="dim cut">${i < 0 ? '' : esc(g.t.slice(i))}</span>` : `<span class="dim cut">${esc(g.t)}</span>`}</div>` }).join('')}</div>`
    : ''
  return `<div class="dfold open${heavy ? ' heavy' : ''}">${head}<div class="dpanel"><div class="dthis">${tabs}${box}</div>${claude}${log}</div></div>`
}
// ↑ and ↓ at normal weight inside bold words: this font's bold ↓ looks like a double arrow.
const arrows = html => html.replace(/[↑↓]/g, '<span style="font-weight:400">$&</span>')
// The repository card, set apart above the crew: a band with the repository and its branch (ahead, behind),
// then its changes as chips, the pull request and CI as badges, and Details (the Git tab).
const BRANCH_ICON = 'M5 2.5v8M5 10.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM11 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM11 7.5c0 2.5-6 1.5-6 3'
const branchIcon = role => `<svg class="bico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="${color(role)}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${BRANCH_ICON}"/></svg>`
const REPO_ICON = 'M3 2.5h8.5a1 1 0 0 1 1 1v10H4a1 1 0 0 1-1-1zM3 11.5a1 1 0 0 1 1-1h8.5'
const repoIcon = role => `<svg width="17" height="14" viewBox="0 1 17 14" fill="none" stroke="${color(role)}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${REPO_ICON}"/></svg>`
// A chip or badge: its words on a wide page, and (n) its shorter form or none ('') at 450 px.
const gitBit = (p, cls) => {
  const one = t => `<span class="${cls}" style="color:${color(p.role)};font-weight:${p.b ? 700 : 400}">${arrows(esc(t))}</span>`
  return p.n === undefined ? one(p.t) : W(one(p.t), p.n ? one(p.n) : '')
}
const repoCard = gc => {
  if (!gc) return ''
  if (gc.off) return `<div class="repo off"><div class="rband">${repoIcon('faint')}<span class="cut faint">${esc(gc.off)}</span></div></div>`
  const behind = gc.behind ? `<span class="fix amber b">${W(arrows(`↓${gc.behind} behind`), arrows(`↓${gc.behind}`))}</span>` : ''
  const band = `<div class="rband">${repoIcon('dim')}<span class="rname" title="${esc(gc.origin)}">${W(esc(gc.repo), esc(gc.repoN))}</span>${gc.fork ? `<span class="rbadge fork dim" title="fork of ${esc(gc.fork)}">fork</span>` : ''}${branchIcon(gc.conflict ? 'red' : 'dim')}<span class="rbr" title="${esc(gc.branch)}">${esc(gc.branch)}${gc.worktree ? W('<span class="dim" style="font-weight:400"> · worktree</span>') : ''}</span><span class="grow"></span>${gc.ahead ? `<span class="fix dim">${arrows(`↑${gc.ahead}`)}</span>` : ''}${behind}</div>`
  const chips = (gc.chips ?? []).map(p => gitBit(p, `chip${p.tint ? ' tint' : ''}`)).join('')
  const badges = (gc.badges ?? []).map(p => gitBit(p, p.bare ? 'fix' : 'rbadge')).join('')
  const details = btn(gc.act, gc.open ? 'Hide' : 'Details', `u fix small${gc.open ? ' text' : ''}`, gc.open ? 'Close the Git tab' : 'Open the Git tab', 'git-details')
  return `<div class="repo${gc.conflict ? ' conflict' : ''}">${band}<div class="rl2">${chips}<span class="grow"></span>${badges}${details}</div></div>`
}
// A card whose pips, "Step n of m" and Details don't fit even with the step's name cut away (a page
// narrower than 450, or deep nesting) shows "Step n of m" alone.
const fitPips = () => {
  for (const l2 of $('crew').querySelectorAll('.l2')) if (l2.querySelector('.pips') && l2.scrollWidth > l2.clientWidth + 1) l2.querySelector('.pips').remove()
}

// 3 · Touched
// A nested chat touched the file: the log's chat bubble in its colour, filled while it edits the file now.
const chatMark = m =>
  `<svg width="11" height="11" viewBox="0 0 16 16" fill="${m.fill ? color(m.hue) : 'none'}" stroke="${color(m.hue)}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg>`
const drawTouched = () => {
  const t = V.touched
  const head = `<div class="row"><span class="b">Touched</span><span class="dim">${esc(t.sum)}${t.nested ? W(esc(t.nested)) : ''}</span><span class="grow"></span>${t.open ? btn(t.open, 'Open folder', 'u') : ''}</div>`
  const rows = t.folders.length
    ? t.folders.map(d => `<div class="row" data-more="${d.more}"><span class="folder" title="${esc(d.name)}">${esc(d.name)}</span>${d.files.map(f => btn(f.act, `<span class="tf" title="${esc(f.title ?? f.name)}">${f.on ? `<span style="color:${color(f.on)}">●</span>` : ''}${f.chat ? chatMark(f.chat) : ''}${f.demo ? '<span class="dtag" title="A pretend file of the demo">demo</span>' : ''}<span class="tn" style="color:${f.errs ? 'var(--red)' : f.read ? 'var(--dim)' : 'var(--text)'}">${esc(f.name)}</span></span>${f.errs ? `<span class="red b"> ✕${f.errs}</span>` : ''}${f.add ? `<span class="green"> ${esc(f.add)}</span>` : ''}${f.del ? `<span class="dim"> ${esc(f.del)}</span>` : ''}`, 'fix tfile')).join('')}${d.more ? btn(t.more, `+${d.more} more`, 'u fix tmore') : ''}</div>`).join('')
    : `<div class="row dim">No files yet. Folders show here as the Claudes open files.</div>`
  $('touched').innerHTML = head + rows
  fitTouched()
}
// A folder's files that don't fit its row go into its "+N more" (the Files tab), never cut in half; one
// file alone that still doesn't fit ends in … (its whole path on hover).
const fitTouched = () => {
  for (const row of $('touched').querySelectorAll('.row[data-more]')) {
    let more = Number(row.dataset.more) || 0
    const files = [...row.querySelectorAll('.tfile')]
    while (row.scrollWidth > row.clientWidth + 1 && files.length > 1) {
      files.pop().remove()
      more++
      row.querySelector('.tmore')?.remove()
      row.insertAdjacentHTML('beforeend', btn(V.touched.more, `+${more} more`, 'u fix tmore'))
    }
    if (files.length === 1 && row.scrollWidth > row.clientWidth + 1) files[0].classList.add('lone')
  }
}

// 4 · The viewer
const drawTabs = () => band('tabs', [V.tabs, V.tab, V.q, following()], paintTabs)
// The log's tools row (Activity only): whose lines and which, clear; the count; copy, download, save.
const KINDS = [
  ['', 'All lines', 'lines'],
  ['nothought', 'No thoughts', 'lines'],
  ['edit', 'Edits', 'edits'],
  ['shell', 'Commands', 'commands'],
  ['bad', 'Failures', 'failures'],
]
const filt = (() => {
  try {
    const f = JSON.parse(store.get('crew.filter') || '{}')
    // Who: '' everyone, '@this' this chat only, 'w:<name>' one of this chat's, 'c:<name>' a nested chat (all of it).
    const who = String(f.who ?? '')
    return { who: who && !/^(@this|[wc]:)/.test(who) ? `w:${who}` : who, kind: KINDS.some(k => k[0] === f.kind) ? f.kind : '' }
  } catch {
    return { who: '', kind: '' }
  }
})()
const filtered = () => !!(filt.who || filt.kind)
// (A project chat's lines show only while the Who list names the project or that chat.)
const whoOk = l =>
  filt.who.startsWith('p:')
    ? !!l.proj && (filt.who === 'p:*' || l.proj === filt.who.slice(2))
    : !l.proj && (!filt.who || (filt.who === '@this' ? !l.chat : filt.who.startsWith('c:') ? l.chat === filt.who.slice(2) : !l.chat && l.who === filt.who.slice(2)))
const shown = l => whoOk(l) && (!filt.kind || (filt.kind === 'nothought' ? !l.thought : filt.kind === 'bad' ? !!l.bad : l.kind === filt.kind))
// This chat's names (You, Claude, its helpers) and the nested chats' short names, as the Who list offers them.
const whoList = () => {
  const mine = ['You']
  const chats = []
  for (const l of LOG) {
    if (l.proj) continue
    if (l.chat) chats.includes(l.chat) || chats.push(l.chat)
    else mine.includes(l.who) || mine.push(l.who)
  }
  for (const r of V.rows ?? []) if (!r.id.startsWith('chat-') && !mine.includes(r.name)) mine.push(r.name)
  if (filt.who.startsWith('w:') && !mine.includes(filt.who.slice(2))) mine.push(filt.who.slice(2))
  if (filt.who.startsWith('c:') && !chats.includes(filt.who.slice(2))) chats.push(filt.who.slice(2))
  const project = (V.project ?? []).map(r => [r.id.replace(/^chat-/, ''), r.title])
  return { mine, chats, project }
}
const whoWord = () => (filt.who === '@this' ? 'this chat' : filt.who === 'p:*' ? 'this project' : filt.who.startsWith('p:') ? (V.project ?? []).find(r => r.id === `chat-${filt.who.slice(2)}`)?.title ?? 'a chat' : filt.who.slice(2) || 'anyone')
// The count: this chat's log (with its nested chats), and the project's lines only while they are picked.
const countHtml = () => {
  const n = filt.who.startsWith('p:') ? LOG.length : LOG.reduce((s, l) => s + (l.proj ? 0 : 1), 0)
  // Unfiltered: the chat's lines, those still saved before the oldest here too (so a reload doesn't lower it).
  if (!filtered()) {
    const all = n + (older === 'end' || filt.who.startsWith('p:') ? 0 : savedLeft())
    return W(`${all} line${all === 1 ? '' : 's'}`)
  }
  const k = LOG.reduce((s, l) => s + (shown(l) ? 1 : 0), 0)
  return W(`${k} of ${n} lines`, `${k}/${n}`)
}
const drawTools = () => {
  const row = $('tools')
  row.hidden = V.tab !== 'activity'
  if (row.hidden) return
  const names = whoList()
  band('toolsWho', [names, filt.who], () => {
    const w = $('fWho')
    const opt = (v, t) => `<option value="${esc(v)}"${filt.who === v ? ' selected' : ''}>${esc(t)}</option>`
    const grouped = names.chats.length || names.project.length
    w.innerHTML = [
      opt('', 'Everyone'),
      ...(grouped
        ? [opt('@this', 'This chat only'), `<optgroup label="This chat">`, ...names.mine.map(n => opt(`w:${n}`, n)), `</optgroup>`, ...(names.chats.length ? [`<optgroup label="Nested chats">`, ...names.chats.map(n => opt(`c:${n}`, n)), `</optgroup>`] : [])]
        : names.mine.map(n => opt(`w:${n}`, n))),
      ...(names.project.length ? [`<optgroup label="This project">`, opt('p:*', 'Whole project'), ...names.project.map(([id, t]) => opt(`p:${id}`, t)), `</optgroup>`] : []),
    ].join('')
    w.classList.toggle('on', !!filt.who)
  })
  band('toolsKind', filt.kind, () => {
    const k = $('fKind')
    k.innerHTML = KINDS.map(([v, t]) => `<option value="${v}"${filt.kind === v ? ' selected' : ''}>${t}</option>`).join('')
    k.classList.toggle('on', !!filt.kind)
  })
  band('toolsRest', [filtered(), V.logActs, V.logSave], () => {
    $('toolsRest').innerHTML = [
      filtered() ? `<button class="nb u dim" data-clear="1" aria-label="Clear the filter">${W('✕ clear', '✕')}</button>` : '',
      `<span class="grow"></span>`,
      `<span id="count" class="count"></span>`,
      V.logSave?.busy ? `<span class="faint">saving…</span>` : V.logSave?.at ? `<span class="faint w" title="${esc(V.logSave.file)}">saved ${esc(V.logSave.at.slice(0, 5))}</span>` : '',
      btn(V.logActs.copy, uiIcon('copy'), 'ib', 'Copy the whole log as Markdown'),
      btn(V.logActs.download, uiIcon('download'), 'ib', 'Download the log as a .md file'),
      btn(V.logActs.save, uiIcon('save'), 'ib', 'Save the log and a summary into this project'),
    ].join('')
    last.count = ''
  })
  // The count changes with every line: only its words.
  band('count', [LOG.length, filtered() && LOG.filter(shown).length, older, V.older?.left], () => ($('count').innerHTML = countHtml()))
  fitTools()
}
// The bar's shorter words when its long ones don't fit (a filter on, "saved 15:55").
const fitTools = () => {
  const t = $('tools')
  t.classList.remove('tight')
  const over = x => !!x && x.scrollWidth > x.clientWidth + 1
  if (!(t.querySelector('#toolsRest > .grow')?.getBoundingClientRect().width >= 1) || over($('count')) || over(t.querySelector('#toolsRest > .faint'))) t.classList.add('tight')
}
const paintTabs = () => {
  $('tabs').innerHTML = [
    ...V.tabs.map(t => (t.t === '⌕' || t.t === '⚙' ? btn(t.act, uiIcon(t.t === '⌕' ? 'search' : 'settings'), `ib tip-l${t.on ? ' on' : ''}`, t.label) : btn(t.act, t.n ? W(esc(t.t), esc(t.n)) : esc(t.t), t.on ? 'on' : '', t.label))),
    `<span class="grow"></span>`,
    `<button class="nb ib" data-scroll="up" aria-label="Older" data-tip="Older lines">${uiIcon('up')}${W('older')}</button>`,
    `<button class="nb ib" data-scroll="down" aria-label="Newer" data-tip="Newer lines">${uiIcon('down')}${W('newer')}</button>`,
    (V.tab === 'activity' || bodyMode === 'details') && !following()
      ? `<button class="nb ib wake" data-scroll="end" aria-label="Latest" data-tip="Paused: jump to the newest line and follow it again">${uiIcon('latest')}${W('latest')}</button>`
      : `<button class="nb ib" data-scroll="end" aria-label="Latest" data-tip="The newest line">${uiIcon('latest')}${W('latest')}</button>`,
  ].join('')
  const sr = $('searchRow')
  sr.hidden = V.tab !== 'search'
  const box = $('search')
  if (document.activeElement !== box) box.value = V.q ?? ''
}
// The log as the page holds it: every line it was sent or loaded, oldest first, by key.
const LOG = []
const byKey = new Map()
const sigOf = new Map()
const LOG_MAX = 5000
// All of an opened line, as the mod sent it back (asked for when the line is opened).
const wholeOf = new Map()
// Details' Log: the lines of the Claude shown, by key (drawn as the Activity log's are).
const DETAIL = new Map()
const lineOf = k => byKey.get(k) ?? DETAIL.get(k)
// One line of the log, in its wrapper (the line, and all of it below when it is open).
// The box under an opened line: what happened, as rows of a gutter mark, words and a button, at most
// 12 rows of content (a faint row says how many more).
const MAX_ROWS = 12
const row = (t, role, o = {}) =>
  `<div class="br${o.gap ? ' gap' : ''}">${o.g ? `<span class="g" style="color:${color(o.gc ?? 'dim')}">${o.g}</span>` : ''}<span class="bt${o.b ? ' b' : ''}${o.i ? ' i' : ''}" style="color:${color(role)}">${o.html ?? escS(t)}</span>${o.btn ?? ''}</div>`
const faintRow = t => row(t, 'faint', { gap: true })
const boxHtml = l => {
  const got = wholeOf.get(l.key)
  const t = got?.text
  if (l.thought) return [row(t ?? l.text, 'dim', { i: true })]
  if (!l.more) return [row(l.text, 'text')]
  if (t === undefined) return [row('…', 'faint')]
  const lines = t.split('\n')
  const earlier = (s, n) => Number(s?.match(/^… (\d+) earlier lines$/)?.[1] ?? 0) + n
  if (l.kind === 'shell') {
    // $ the command, the last lines of its output, and how it ended.
    const [cmd, ...rest] = lines
    const end = /^(✓|✕|started in the background)/.test(rest[rest.length - 1] ?? '') ? rest.pop() : ''
    const cut = /^… \d+ earlier lines$/.test(rest[0] ?? '') ? rest.shift() : ''
    const out = rest.slice(-MAX_ROWS)
    const before = earlier(cut, rest.length - out.length)
    return [
      row(cmd, 'text', { b: true }),
      ...(before ? [faintRow(`… ${before} earlier lines`)] : []),
      ...out.map((x, i) => row(x, 'dim', { gap: i === 0 && !before })),
      ...(end ? [row(end, end.startsWith('✓') ? 'green' : end.startsWith('✕') ? 'red' : 'faint', { b: true, gap: true })] : []),
      ...(l.run ? [faintRow('Still running: its output shows here when it ends.')] : []),
    ]
  }
  if (l.bad) {
    // What it tried, that it failed, and the error.
    const cut = /^… \d+ earlier lines$/.test(lines[0]) ? lines.shift() : ''
    const err = lines.slice(-MAX_ROWS)
    const before = earlier(cut, lines.length - err.length)
    return [row(l.text, 'text'), row('✕ Failed', 'red', { b: true, gap: true }), ...(before ? [row(`… ${before} earlier lines`, 'faint')] : []), ...err.map(x => row(x, 'text'))]
  }
  const head = lines[0].match(/^(.*) \+(\d+) −(\d+)$/)
  if (head) {
    // An edit: its file, +added −removed, Open diff; the lines it took out and put in.
    const [, path, add, del] = head
    const diff = lines.slice(1)
    const more = /^… \d+ more changed lines$/.test(diff[diff.length - 1] ?? '') ? Number(diff.pop().match(/\d+/)[0]) : 0
    const shownDiff = diff.slice(0, MAX_ROWS)
    const left = more + diff.length - shownDiff.length
    const name = path.split('/').pop()
    return [
      row('', 'text', {
        html: `${W(esc(path), esc(name))} <span class="green">+${add}</span><span class="dim"> −${del}</span>`,
        btn: got.act ? btn(got.act, 'Open diff', 'u fix') : '',
      }),
      // (A blank line comes as a bare "+" or "-": its trailing space is trimmed.)
      ...shownDiff.map((x, i) => (x.startsWith('+') ? row(x.slice(2), 'text', { g: '+', gc: 'green', gap: i === 0 }) : row(x.slice(2), 'dim', { g: '−', gap: i === 0 }))),
      ...(left ? [faintRow(`… ${left} more changed lines`)] : []),
    ]
  }
  return lines.slice(0, MAX_ROWS).map(x => row(x, 'text'))
}
// One line of the log, in its wrapper (the line, and its box below when it is open).
const logLine = l => {
  const open = opened.has(l.key)
  // A nested chat's line: a bubble in its colour, its short name (its title on hover), and the helper there first.
  const lead = l.chat
    ? `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="${color(l.dot)}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg>`
    : `<span style="color:${color(l.dot)}">●</span>`
  // A click on the line opens it (and again folds it); › marks one with more than it shows.
  return `<div class="lw" data-k="${esc(l.key)}"><div class="ln${l.more ? ' can' : ''}${open ? ' open' : ''}" data-line="${esc(l.key)}"><span class="when">${esc(l.time.slice(0, 5))}<span class="sec">${esc(l.time.slice(5))}</span></span><span class="wcol" title="${l.chat ? `Nested chat: ${esc(l.chatTitle || l.chat)}` : esc(l.who)}"><span class="lead">${lead}</span><span class="who">${esc(l.who)}</span></span>${icon(l.kind, l.run ? 'green' : l.bad ? 'red' : l.tone === 'amber' ? 'amber' : 'dim', 13, 1.8)}<span class="cut ${l.thought ? 'thought' : l.dim ? 'dim' : l.tone === 'amber' ? 'amber b' : ''}">${l.by ? `<span class="dim" style="font-style:normal">${esc(l.by)} · </span>` : ''}${escS(l.text)}</span>${l.more ? `<span class="more" aria-hidden="true">${open ? '▾' : '›'}</span>` : ''}${l.run ? `<span class="dur run">${timer('r', l.at)}</span>` : `<span class="dur${l.bad ? ' red' : ''}">${l.bad ? '✕ ' : ''}${esc(l.dur)}</span>`}</div>${open ? `<div class="box${l.bad ? ' bad' : ''}">${boxHtml(l).join('')}</div>` : ''}</div>`
}
// A line the page's width cuts off can be opened too: marked like the others.
const markCut = root => {
  for (const ln of root.querySelectorAll('.ln:not(.can):not(.open)')) {
    const cut = ln.querySelector('.cut')
    if (cut && cut.scrollWidth > cut.clientWidth + 1) {
      ln.classList.add('can')
      cut.insertAdjacentHTML('afterend', '<span class="more" aria-hidden="true">›</span>')
    }
  }
}
const lineEl = k => $('body').querySelector(`.lw[data-k="${CSS.escape(k)}"]`)
// Puts a line's element in by its place in LOG, before the next line that is drawn (or at the end).
const place = (l, i) => {
  const body = $('body')
  body.querySelector('.empty')?.remove()
  let next
  for (let j = i + 1; j < LOG.length && !next; j++) next = lineEl(LOG[j].key)
  if (next) next.insertAdjacentHTML('beforebegin', logLine(l))
  else body.insertAdjacentHTML('beforeend', logLine(l))
  const el = lineEl(l.key)
  if (el) markCut(el)
}
// Draws one line again where it is (it changed, or was opened or folded), or takes it out if the filter hides it now.
const redrawLine = k => {
  if (bodyMode === 'details') {
    const l = DETAIL.get(k)
    const el = lineEl(k)
    if (l && el) el.outerHTML = logLine(l)
    const now = lineEl(k)
    if (now) markCut(now)
    return
  }
  const el = lineEl(k)
  const l = byKey.get(k)
  if (!l) return
  if (!shown(l)) return el?.remove()
  if (!el) return place(l, LOG.indexOf(l))
  el.outerHTML = logLine(l)
  const now = lineEl(k)
  if (now) markCut(now)
}
// New and changed lines from the mod: a changed one is drawn again in place, a new one put in by its
// time (nearly always at the end).
const mergeLog = lines => {
  const drawn = bodyMode === 'activity'
  for (const l of lines) {
    const sig = JSON.stringify(l)
    if (byKey.has(l.key)) {
      if (sigOf.get(l.key) === sig) continue
      sigOf.set(l.key, sig)
      // Replaced whole: a mark the line no longer has (run, bad, more) goes with the old one.
      LOG[LOG.indexOf(byKey.get(l.key))] = l
      byKey.set(l.key, l)
      // It finished: what came of it is asked for again if it is open.
      wholeOf.delete(l.key)
      if (opened.has(l.key) && l.more) send({ open: l.key })
      if (drawn) redrawLine(l.key)
      continue
    }
    let i = LOG.length
    while (i > 0 && LOG[i - 1].at > l.at) i--
    LOG.splice(i, 0, l)
    byKey.set(l.key, l)
    sigOf.set(l.key, sig)
    if (drawn && shown(l)) place(l, i)
  }
  // A very long log drops its oldest lines (Load older brings them back).
  while (LOG.length > LOG_MAX) {
    const l = LOG.shift()
    byKey.delete(l.key)
    sigOf.delete(l.key)
    wholeOf.delete(l.key)
    if (drawn) lineEl(l.key)?.remove()
    older = 'idle'
  }
}
// ── The log's columns: Time | Who | What | Took, sized by dragging the bars between them (as Explorer's
// details view), kept per browser for the wide page and the narrow one. What takes the rest, never under 120.
const COLS = { time: [40, 100], who: [12, 200], took: [36, 100] }
// (Who at 96 on a wide page: a name of about ten characters, as "docs-build", fits.)
const COL_DEFAULT = { wide: { time: 62, who: 96, took: 60 }, narrow: { time: 40, who: 72, took: 60 } }
const colBar = (col, label) => `<span class="bar" data-col="${col}" role="separator" aria-orientation="vertical" aria-label="Resize ${label}" tabindex="0"><i></i></span>`
const COL_HEAD = `<div id="colHead" class="colhead"><span class="h-time">Time</span>${colBar('time', 'Time')}<span class="h-who">Who</span>${colBar('who', 'Who')}<span class="h-what">What</span>${colBar('took', 'Took')}<span class="h-took">Took</span></div>`
// The widths wanted (saved, or the defaults), and the widths drawn: those fitted to the room there is now.
const want = { ...COL_DEFAULT.wide }
const cols = { ...COL_DEFAULT.wide }
let colSet = ''
const colKey = () => `crew.cols.${colSet}`
// What has left: the log's width less the three columns and the three 8px gaps between the four.
const whatRoom = () => $('body').clientWidth - 8 - cols.time - cols.who - cols.took - 24
const showCols = () => {
  const b = $('body')
  for (const k of Object.keys(COLS)) b.style.setProperty(`--c-${k}`, `${cols[k]}px`)
  b.classList.toggle('short-time', cols.time < 62)
  b.classList.toggle('no-name', cols.who < 40)
}
// Within the limits, and What never under 120: Who gives way first, then Time, then Took.
const fitCols = () => {
  for (const [k, [lo, hi]] of Object.entries(COLS)) cols[k] = Math.round(Math.min(hi, Math.max(lo, Number(want[k]) || lo)))
  if ($('body').clientWidth > 0) for (const k of ['who', 'time', 'took']) cols[k] = Math.max(COLS[k][0], cols[k] - Math.max(0, 120 - whatRoom()))
  showCols()
}
// The wide page's widths, or the narrow one's (each kept apart).
const loadCols = () => {
  const set = $('app').classList.contains('narrow') ? 'narrow' : 'wide'
  if (set === colSet) return fitCols()
  colSet = set
  let saved = {}
  try {
    saved = JSON.parse(store.get(colKey()) || '{}') ?? {}
  } catch {}
  for (const k of Object.keys(COLS)) want[k] = Number.isFinite(saved[k]) ? saved[k] : COL_DEFAULT[set][k]
  fitCols()
}
const sizeCol = (col, w) => {
  const [lo, hi] = COLS[col]
  // Wider only as far as What keeps 120.
  cols[col] = Math.round(Math.max(lo, Math.min(hi, w, w > cols[col] ? cols[col] + Math.max(0, whatRoom() - 120) : w)))
  want[col] = cols[col]
  showCols()
}
const saveCols = () => {
  store.set(colKey(), JSON.stringify(want))
  if (bodyMode === 'activity') remark()
}
// Its column fitted to the widest value among the loaded lines (one character of this font is as wide as any).
const fitCol = col => {
  const probe = document.createElement('span')
  probe.textContent = '0000000000'
  $('body').append(probe)
  const ch = probe.getBoundingClientRect().width / 10 || 7
  probe.remove()
  const chars = col === 'time' ? 8 : Math.max(1, ...LOG.map(l => (col === 'who' ? l.who.length : (l.run ? 9 : (l.bad ? 2 : 0) + String(l.dur).length))))
  sizeCol(col, Math.ceil(chars * ch) + (col === 'who' ? 20 : 2))
  saveCols()
}
document.addEventListener('pointerdown', ev => {
  const b = ev.target.closest?.('.colhead .bar')
  if (!b) return
  ev.preventDefault()
  b.setPointerCapture(ev.pointerId)
  const col = b.dataset.col
  const head = $('colHead')
  b.classList.add('drag')
  dragging(true, 'cols')
  head?.classList.add(`drag-${col}`)
  const x0 = ev.clientX
  const w0 = cols[col]
  // (Took's bar sizes the column to its right: dragging left makes it wider.)
  const move = e => sizeCol(col, w0 + (col === 'took' ? x0 - e.clientX : e.clientX - x0))
  const up = () => {
    b.classList.remove('drag')
    dragging(false, 'cols')
    head?.classList.remove(`drag-${col}`)
    b.removeEventListener('pointermove', move)
    b.removeEventListener('pointerup', up)
    b.removeEventListener('pointercancel', up)
    saveCols()
  }
  b.addEventListener('pointermove', move)
  b.addEventListener('pointerup', up)
  b.addEventListener('pointercancel', up)
})
document.addEventListener('dblclick', ev => {
  const b = ev.target.closest?.('.colhead .bar')
  if (b) fitCol(b.dataset.col)
})
document.addEventListener('keydown', ev => {
  const b = ev.target.closest?.('.colhead .bar')
  if (!b) return
  const col = b.dataset.col
  if (ev.key === 'Enter') fitCol(col)
  else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    ev.preventDefault()
    // The bar moves 8px: right widens the column on its left, narrows Took on its right.
    sizeCol(col, cols[col] + (ev.key === 'ArrowRight' ? 8 : -8) * (col === 'took' ? -1 : 1))
    saveCols()
  }
})
// The log before its first line.
const EMPTY = '<div class="empty">No lines yet: each action, thought and message shows here as the Claudes work.</div>'
// The log whole: its column header, its Load older row, then the lines the filter shows (or why there are none).
const renderLog = () => {
  const body = $('body')
  const lines = LOG.filter(shown)
  const none = LOG.length
    ? ((t) => `<div class="empty one" title="${t}">${t}</div>`)(`No ${KINDS.find(k => k[0] === filt.kind)[2]} from ${esc(whoWord())} in the last ${LOG.length} lines.`)
    : EMPTY
  body.innerHTML = `${COL_HEAD}<div id="olderRow" class="older"></div>${lines.length ? lines.map(logLine).join('') : none}`
  last.older = ''
  drawOlder()
  markCut(body)
}
// Load older: the journal on disk has the lines before the page's oldest. Only on a press.
let older = 'idle'
const savedLeft = () => {
  // The mod counts what is saved before the oldest line it sends; lines the page kept from before then are not left.
  const from = V.log[0]?.at ?? Infinity
  let had = 0
  while (had < LOG.length && LOG[had].at < from) had++
  return Math.max(0, (V.older?.left ?? 0) - had)
}
const drawOlder = () => {
  const el = $('olderRow')
  if (!el) return
  const left = older === 'end' ? 0 : savedLeft()
  band('older', [older, left, V.older?.first, LOG[0]?.time], () => {
    el.hidden = !LOG.length
    el.innerHTML =
      older === 'asking'
        ? `<span class="cut faint">Loading older lines…</span>`
        : left
          ? `<button class="nb ib u text" data-older="1">${uiIcon('up')}${W(`Load ${Math.min(200, left)} older`, `${Math.min(200, left)} older`)}</button><span class="cut faint">${W(`${left} more saved, back to ${esc(V.older.first)}${LOG.some(l => l.chat) ? ' · from every chat' : ''}`, `${left} more, back to ${esc(V.older.first)}`)}</span>`
          : `<span class="cut faint">Start of this chat · ${esc(LOG[0]?.time ?? '')}</span>`
  })
}
const askOlder = () => {
  if (older === 'asking' || !LOG.length) return
  older = 'asking'
  drawOlder()
  send({ older: LOG[0].at })
  // No answer (the mod was busy, or reloaded): the button comes back.
  setTimeout(() => {
    if (older !== 'asking') return
    older = 'idle'
    drawOlder()
  }, 8000)
}
const addOlder = x => {
  if (older !== 'asking' || !LOG.length || x.before !== LOG[0].at) return
  const fresh = x.lines.filter(l => !byKey.has(l.key))
  older = x.end ? 'end' : 'idle'
  for (const l of fresh) {
    byKey.set(l.key, l)
    sigOf.set(l.key, JSON.stringify(l))
  }
  LOG.unshift(...fresh)
  if (bodyMode !== 'activity') return
  // Kept where it was: the lines go in above what you were reading.
  const body = $('body')
  const h = body.scrollHeight
  const top = body.scrollTop
  renderLog()
  body.scrollTop = top + body.scrollHeight - h
  drawTools()
}
// (Details) A bar: its fill, and a tick where auto-compaction runs, taller than the bar.
const segBar = (g, w) =>
  `<svg width="${w}" height="8" viewBox="0 0 ${w} 8" overflow="visible" aria-hidden="true"><rect width="${w}" height="8" rx="4" fill="var(--line)"/><rect width="${Math.max(8, w * Math.min(1, g.bar))}" height="8" rx="4" fill="${color(g.role === 'red' || g.role === 'amber' ? g.role : 'dim')}"/>${typeof g.tick === 'number' ? `<rect x="${w * Math.min(1, g.tick) - 0.5}" y="-2" width="1" height="12" fill="var(--dim)"/>` : ''}</svg>`
const seg = g => {
  const lead = `${g.dot ? `<span style="color:${color(g.dot)}">●</span> ` : ''}${g.icon ? icon(g.icon[0], g.icon[1], 13, 1.8) : ''}${g.bar !== undefined && g.bar !== null ? W(segBar(g, 110), segBar(g, 80)) : ''}`
  const words = (g.parts ? g.parts.map(([t, role]) => `<span style="color:${color(role)}">${esc(t)}</span>`).join('') : g.est ? `≈ <span class="est" title="${esc(g.est)}">${esc(g.t)}</span>` : g.nt ? W(esc(g.t), esc(g.nt)) : g.b ? arrows(esc(g.t)) : esc(g.t)) + (g.tail ? W(esc(g.tail)) : '')
  const cls = [g.b ? 'b' : '', g.i ? 'i' : '', g.u ? 'u' : '', g.flex ? 'cut' : 'fix'].join(' ')
  const style = `${g.parts ? '' : `color:${color(g.role)};`}${g.w ? `width:${g.w}ch;overflow:hidden;text-overflow:ellipsis;` : ''}`
  if (!lead && !words) return ''
  return g.act ? `<button class="nb ${cls}" style="${style}" data-act="${esc(g.act)}"${g.label ? ` aria-label="${esc(g.label)}"` : ''}>${lead}${words}</button>` : `<span class="${cls}" style="${style}display:flex;align-items:center;gap:6px"${g.tip ? ` title="${esc(g.tip)}"` : ''}>${lead}<span class="${g.flex ? 'cut' : ''}">${words}</span></span>`
}
// (Details) A Claude under the one shown: one button that opens its Details. Done ones dim, not bold.
const lead = (hue, chat) =>
  chat
    ? `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="${color(hue)}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg>`
    : `<span class="dot" style="background:${color(hue)}"></span>`
const dRow = r => {
  const sc = stateRole(r)
  const done = r.state === 'done'
  const pips = r.total && r.total <= 15 ? `<span class="pips">${Array.from({ length: r.total }, (_, k) => `<span class="pip" style="${k < r.done ? `background:${color(sc)};` : ''}${k <= r.done ? `border-color:${color(sc)}` : ''}"></span>`).join('')}</span>` : ''
  return `<button class="nb dr${done ? ' done' : ''}" style="--d:${Math.min(3, r.depth)}" data-act="${esc(r.act)}" aria-label="${esc(`Show ${r.name}'s details`)}"><span class="lead">${lead(r.hue, r.chat)}</span><span class="nm"${String(r.name ?? "").length > 10 ? ` title="${esc(r.name)}"` : ""}>${esc(r.name)}</span><span class="st" style="color:${color(sc)}">${esc(r.status)}</span><span class="cut">${esc(r.object)}</span>${done ? '' : pips}<span class="time">${esc(r.time)}</span><span class="dim">›</span></button>`
}
// What a Claude was asked: a fold. Closed, its first line, faint; open, when, and the whole text under it.
// Open or closed is kept in this browser, per Claude.
const askedHtml = a => {
  const open = store.get(`crew.asked.${a.key}`) === 'open'
  const rest = open ? a.when : (a.text.split('\n').find(s => s.trim()) ?? '')
  return `<div class="vl gh"><button class="nb b fix askf" data-asked="${esc(a.key)}" aria-expanded="${open}">${open ? '▾' : '▸'} Asked</button>${rest ? `<span class="cut faint">· ${escS(rest)}</span>` : ''}</div>${open ? `<div class="asked">${escS(a.text)}</div>` : ''}`
}
// Its last replies, oldest first, each with its time in the log's time column. Folded to 3 lines ("show all" when
// cut); opened: its paragraphs, list items and code boxes, and "show less". Which are open is kept while the page is.
const openReplies = new Set()
const fmtReply = t => {
  const out = []
  let para = []
  const flush = () => {
    if (para.length) out.push(`<div class="rpp">${escS(para.join('\n'))}</div>`)
    para = []
  }
  const lines = String(t).replace(/\r/g, '').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i]
    if (/^\s*```/.test(s)) {
      flush()
      const code = []
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i])
      out.push(`<div class="rcode">${escS(code.join('\n'))}</div>`)
      continue
    }
    const li = s.match(/^\s*(?:[-*•+]|(\d+)[.)])\s+(.*)$/)
    if (li) {
      flush()
      out.push(`<div class="rli"><span class="dim">${li[1] ? esc(`${li[1]}.`) : '•'}</span><span>${escS(li[2])}</span></div>`)
    } else if (!s.trim()) flush()
    else para.push(s)
  }
  flush()
  return out.join('')
}
const messagesHtml = () => {
  const list = V.detail?.replies ?? []
  if (!list.length) return ''
  const one = r => {
    const k = String(r.at)
    const open = openReplies.has(k)
    return `<div class="rp"><span class="when">${W(esc(r.time), esc(String(r.time).slice(0, 5)))}</span><div class="rb">${open ? `<div class="rf">${fmtReply(r.text)}</div>` : `<div class="rx">${escS(r.text)}</div>`}<button class="nb u rmore" data-reply="${k}"${open ? '' : ' hidden'}>${open ? 'show less' : 'show all'}</button></div></div>`
  }
  return `<div class="vl gh"><span class="b" style="color:var(--dim)">Messages</span><span class="faint">· ${list.length >= 10 ? 'last 10' : list.length}</span></div>${list.map(one).join('')}`
}
// "show all" only under a reply its 3 lines cut.
const markReplies = root => {
  for (const x of root.querySelectorAll('.rx')) if (x.scrollHeight > x.clientHeight + 1) x.parentElement.querySelector('.rmore').hidden = false
}
const vLine = l => (l.asked ? askedHtml(l.asked) : l.row ? dRow(l.row) : `<div class="vl${l.head ? ' gh' : ''}" style="padding-left:${l.indent || 0}ch">${l.segs.map(seg).join('')}${l.right.length ? `<span class="right">${l.right.map(seg).join('')}</span>` : ''}</div>`)
// Settings, design B ("switches and lists"): a row's label at the left and its control at the right, its
// one-line hint under both (the row's whole width); on/off as switches, the theme as a radio list, the editor
// and Save log as lists; thin lines between.
const settingsHtml = s => {
  // Each row's hint describes its controls (aria-describedby); each control keeps a key (data-fk), so the
  // focus stays on it when a change redraws the panel.
  let n = 0
  const row = (label, hint, inner, narrow = '') => {
    const id = `hint${++n}`
    return `<div class="set"><div class="r1"><span class="lt">${narrow ? W(label, narrow) : label}</span><div class="ctl">${hint ? inner.replaceAll('data-hint', `aria-describedby="${id}"`) : inner.replaceAll(' data-hint', '')}</div></div>${hint ? `<span class="hint" id="${id}">${hint}</span>` : ''}</div>`
  }
  // A switch: pressed, it sets the other value (acts: [off, on]); its word beside it.
  const sw = (label, on, acts, words = ['On', 'Off']) =>
    `<button class="sw${on ? ' lit' : ''}" role="switch" aria-checked="${on}" aria-label="${label}" data-hint data-fk="sw-${label}" data-act="${esc(on ? acts?.[0] : acts?.[1])}"><span></span></button><span class="swt${on ? ' lit' : ''}">${on ? words[0] : words[1]}</span>`
  // The theme: one tab stop (the chosen one), the arrow keys move the choice.
  const radios = s.themes.map(o => `<button class="radio${o.on ? ' lit' : ''}" role="radio" aria-checked="${o.on}" tabindex="${o.on ? 0 : -1}" data-fk="theme-${esc(o.t)}" data-act="${esc(o.act)}"><span class="dot"></span>${esc(o.t)}</button>`).join('')
  const list = (id, label, opts, value) => `<select id="${id}" class="sel" aria-label="${label}" data-hint>${opts.map(([v, t]) => `<option value="${v}"${value === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`
  return [
    row('Theme', 'Colours of this page', `<span class="radios" role="radiogroup" aria-label="Theme" data-hint>${radios}</span>`),
    row('Budget', 'Alerts at 50, 80, 100%<span id="bnote" class="amber" role="status"></span>', `<span class="inp"><span class="dim">$</span><input id="budget" type="number" min="0" step="1" value="${s.budget || ''}" placeholder="none" aria-label="Budget in dollars" data-hint></span><button class="btn" data-budget="set" data-fk="budget-set" data-hint>Set</button><button class="btn ghost" data-budget="clear" data-fk="budget-clear" data-hint>Clear</button>`),
    row('Open files in', 'Where a clicked file opens', list('editor', 'Open files in', [['code', 'VS Code'], ['cursor', 'Cursor'], ['system', 'Default app']], s.editor)),
    row('Files outside project', 'Show them in Touched and Files', sw('Files outside project', !s.hideOutside, [s.outside[1], s.outside[0]], ['Show', 'Hide']), 'Outside files'),
    row('Save log', 'Saves to .claude/crew-logs with a summary', list('autosave', 'Save log', [['manual', 'Manual'], ['task', 'After each task']], s.autoSave ? 'task' : 'manual')),
    row('Test pop-ups', 'When a test run ends', sw('Test pop-ups', s.testToasts, s.toastActs)),
    row('GitHub info', 'Uses the GitHub CLI', sw('GitHub info', s.github, s.githubActs)),
    row('CLAUDE.md', W("This project's instructions for Claude", 'Instructions for Claude'), `<button class="btn" data-act="${esc(s.viewMd)}" data-fk="viewmd" data-hint>${W('View CLAUDE.md', 'View')}</button>`),
    row('Check Claude follows instructions', W('Claude says your name in every reply. A reply without it is flagged and the chat reminded.', 'Claude says your name in every reply; a miss is flagged'), sw('Check Claude follows instructions', s.nameOn, s.nameActs), 'Check instructions'),
    ...(s.nameOn
      ? [
          `<div class="set sub">${row(
            'Your name',
            s.nameLine ? `Crew added 1 line to CLAUDE.md · <button class="nb u faint" data-act="${esc(s.viewMd)}" data-fk="viewmd2">View</button>` : 'Type your name',
            `<span class="inp name"><input id="myName" type="text" maxlength="40" value="${esc(s.myName)}" placeholder="Your name" aria-label="Your name" autocomplete="off" data-hint></span>`,
          )}</div>`,
        ]
      : []),
    row('Disk watch', W('Drive health and heavy writing, at the bottom of the crew', 'Drive health and heavy writing'), sw('Disk watch', s.diskOn, s.diskActs)),
    row('Demo', 'A pretend session', s.demoOn ? `<span class="green">Demo running</span><button class="btn" data-act="${esc(s.demoStop)}" data-fk="demo" data-hint>■ Stop demo</button>` : `<button class="btn" data-act="${esc(s.demo)}" data-fk="demo" data-hint>▶ Try demo</button>`),
    row('Version', '', `<span class="faint">Claude Crew ${esc(s.version)}</span>`),
  ].join('')
}
// The project's CLAUDE.md, read-only: its path (cut from the left), a read-only chip, how many lines and when
// it changed; then the file, its lines numbered, headings bold, Crew's line marked with a note under it.
// None: a short box that says so.
const mdHtml = m => {
  const short = m.path.length > 48 ? `…/${m.path.split('/').slice(-2).join('/')}` : m.path
  const path = `<span class="cut dim mdpath" title="${esc(m.path)}">${esc(short)}</span>`
  if (m.missing) return `<div class="mdhead">${path}</div><div class="mdbox none"><b class="dim">No CLAUDE.md in this project</b><span class="faint small">${W('Claude reads one from the project folder when there is one.', 'Claude reads one from the project folder.')}</span></div>`
  const n = m.lines.length
  const ago = m.at ? `changed ${agoShort(Date.now() - m.at)} ago` : ''
  const meta = W(`${n} line${n === 1 ? '' : 's'}${ago ? ` · ${ago}` : ''}`, `${n} line${n === 1 ? '' : 's'}`)
  const rows = m.lines
    .map((l, i) => `<div class="mdl${l.crew ? ' crew' : ''}"><span class="mdn">${i + 1}</span><span class="mdt${l.head ? ' head' : ''}">${escS(l.t) || ' '}</span></div>${l.crew ? '<div class="mdnote">✻ Crew added this line. Turning the check off removes it.</div>' : ''}`)
    .join('')
  return `<div class="mdhead">${path}<span class="chip ro">read-only</span><span class="grow"></span><span class="faint fix">${meta}</span></div><div class="mdbox">${rows}</div>`
}
// Details' Log: its title, Load older when more are saved, then the lines oldest first, as Activity draws them.
let detailWho = ''
let keepFrom = null
const detailLog = () => {
  const d = V.detail
  if (!d?.lines.length) return ''
  const older = d.left ? `<div class="older"><button class="nb ib u text" data-dolder="1">${uiIcon('up')}${W(`Load ${Math.min(200, d.left)} older`, `${Math.min(200, d.left)} older`)}</button><span class="cut faint">${W(`${d.left} more saved`, `${d.left} more`)}</span></div>` : ''
  return `<div class="vl gh"><span class="b" style="color:var(--dim)">Log</span></div>${older}${d.lines.map(logLine).join('')}`
}
// The log follows the newest line (at the bottom), as a terminal does, while you are at the bottom and
// no line is open; scrolling up or opening a line pauses it. ⤓ latest (lit while paused) follows again.
let stuck = true
const following = () => stuck && !opened.size
// What #body holds now: 'activity' (the log, kept and added to), or another tab's lines, drawn whole when they change.
let bodyMode = ''
const drawBody = () => {
  const body = $('body')
  if (V.tab === 'settings' && V.settings) {
    // Not while you are typing a budget. (A control just changed keeps the focus, on its new self.)
    const ae = document.activeElement
    if (!(body.contains(ae) && ae !== body && /^(INPUT|TEXTAREA)$/.test(ae.tagName ?? ''))) band('body', ['settings', V.settings], () => keepFocus(body, () => (body.innerHTML = settingsHtml(V.settings))))
    bodyMode = 'settings'
    return
  }
  if (V.tab === 'claude' && V.detail) {
    // A Claude's Details open at their top; once you scroll to the bottom, the Log follows its newest line
    // as Activity does (scrolling up or opening a line pauses it, ⤓ latest follows again).
    const who = JSON.stringify(V.lines[0] ?? '')
    const fresh = bodyMode !== 'details' || detailWho !== who
    if (fresh) last.body = ''
    band('body', ['details', V.lines, V.detail], () => {
      const top = body.scrollTop
      DETAIL.clear()
      for (const l of V.detail.lines) DETAIL.set(l.key, l)
      body.innerHTML = V.lines.map(vLine).join('') + messagesHtml() + detailLog()
      markCut(body)
      markReplies(body)
      // (Older lines came in above: kept where you were reading.)
      body.scrollTop = fresh ? 0 : keepFrom !== null ? body.scrollHeight - keepFrom : top
      keepFrom = null
    })
    if (fresh) {
      detailWho = who
      stuck = false
    }
    bodyMode = 'details'
    if (!fresh && following()) body.scrollTop = body.scrollHeight
    return
  }
  if (V.tab === 'claudemd' && V.md) {
    band('body', ['md', V.md], () => (body.innerHTML = mdHtml(V.md)))
    bodyMode = 'lines'
    return
  }
  if (V.tab !== 'activity') {
    band('body', [V.tab, V.lines], () => (body.innerHTML = V.lines.map(vLine).join('')))
    bodyMode = 'lines'
    return
  }
  if (bodyMode !== 'activity') {
    bodyMode = 'activity'
    last.body = ''
    mergeLog(V.log)
    renderLog()
  } else {
    const was = LOG.length
    mergeLog(V.log)
    // The first line came: the empty word goes, the Load older row shows.
    if (!was && LOG.length) renderLog()
    drawOlder()
  }
  if (following()) body.scrollTop = body.scrollHeight
}
$('body').addEventListener('scroll', () => {
  const body = $('body')
  stuck = body.scrollHeight - body.scrollTop - body.clientHeight < 24
  if (V) drawTabs()
})
// The page or the drag line changes the log's height: it stays on the newest line if it was there.
// A new width cuts other lines: their › is set again.
// (So does a column sized.)
const remark = () => {
  const body = $('body')
  for (const ln of body.querySelectorAll('.ln.can:not(.open)'))
    if (!byKey.get(ln.dataset.line)?.more) {
      ln.classList.remove('can')
      ln.querySelector('.more')?.remove()
    }
  markCut(body)
}
let logW = 0
new ResizeObserver(() => {
  const body = $('body')
  if (body.clientWidth !== logW) {
    logW = body.clientWidth
    loadCols()
    if (bodyMode === 'activity') remark()
  }
  if ((V?.tab === 'activity' || bodyMode === 'details') && following()) body.scrollTop = body.scrollHeight
}).observe($('body'))
// Narrow, as the design's 450 px board: the shorter words, and the narrow page's column widths.
// (The folded Disk watch row fitted again whenever the crew's width changes.)
new ResizeObserver(() => fitDisk($('crew').querySelector('.dhead'))).observe($('crew'))
new ResizeObserver(([e]) => {
  $('app').classList.toggle('narrow', e.contentRect.width < 520)
  loadCols()
  // The cards and Touched again, so pips and files that went for want of room come back when there is room.
  if (V) {
    last.crew = ''
    last.head = ''
    last.touched = ''
    band('crew', [V.rows, V.recap, V.project, V.projectOlder, V.git, V.others, V.disk], drawCrew)
    band('head', [V.head, V.v], drawHead)
    last.limits = ''
    band('limits', V.limits, drawLimits)
    band('touched', V.touched, drawTouched)
  }
  fitTools()
}).observe($('app'))

// The card list narrower or wider without a redraw (its scrollbar came or went): what is cut, measured again.
new ResizeObserver(() => markCards()).observe($('crew'))
// A redraw keeps the card being looked at in place when rows come or go above it: the focused one's card, else the
// first one in view; only when the list is scrolled (at the top, new rows simply show).
const ANCHOR = '[data-card],[data-fold],[data-pfold]'
const anchorKey = el => (el.dataset.card ? `c:${el.dataset.card}` : el.dataset.fold !== undefined ? `f:${el.dataset.fold}` : `p:${el.dataset.pfold}`)
const scrollerOf = el => {
  for (let x = el?.parentElement; x; x = x.parentElement) if (x.scrollHeight > x.clientHeight && /(auto|scroll)/.test(getComputedStyle(x).overflowY)) return x
  return null
}
const keepPlace = (box, paint) => {
  const sc = typeof getComputedStyle === 'function' ? scrollerOf(box) : null
  if (!sc || sc.scrollTop <= 0) return paint()
  const r = sc.getBoundingClientRect()
  const top = r.top
  const bottom = Math.min(r.bottom, typeof innerHeight === 'number' ? innerHeight : r.bottom)
  const mid = (top + bottom) / 2
  const ae = document.activeElement
  const mine = ae && box.contains(ae) ? ae.closest(ANCHOR) : null
  // (What is looked at: the focused one's card, else the one nearest the middle of the view whose own height the
  // redraw didn't change; a card that grows, or a fold or project starting above that holds the rows that move,
  // can't hold the place.)
  const all = [...box.querySelectorAll(ANCHOR)]
  const was = new Map()
  for (const x of all) {
    const b = x.getBoundingClientRect()
    if (x === mine || (b.bottom > top && b.top < bottom)) was.set(anchorKey(x), { top: b.top, h: b.height })
  }
  if (!was.size) {
    const x = all.find(x => x.getBoundingClientRect().bottom > top)
    if (x) was.set(anchorKey(x), { top: x.getBoundingClientRect().top, h: -1 })
  }
  if (!was.size) return paint()
  paint()
  const now = new Map([...box.querySelectorAll(ANCHOR)].filter(x => was.has(anchorKey(x))).map(x => [anchorKey(x), x.getBoundingClientRect()]))
  const mk = mine ? anchorKey(mine) : ''
  let best = null
  for (const [k, b] of now) {
    const o = was.get(k)
    const score = k === mk ? -2 : Math.abs(b.height - o.h) < 0.5 ? -1 : 0
    const d = Math.abs(o.top - mid)
    if (!best || score < best.score || (score === best.score && d < best.d)) best = { score, d, shift: b.top - o.top }
  }
  if (best && best.shift) sc.scrollTop += best.shift
}
// A band is drawn again only when its part of the view changed.
const last = {}
// A redraw keeps the focus where it was: on the control with the same key (data-fk, else its id).
// A press may ask for the focus to go where its result shows (wantFocus: a pick from the redrawn box, for a while).
let wantFocus = null
const keepFocus = (box, paint) => {
  const ae = typeof document !== 'undefined' ? document.activeElement : null
  const k = ae && ae !== document.body && box?.contains?.(ae) ? ae.dataset?.fk || (ae.id ? `#${ae.id}` : '') : ''
  paint()
  if (wantFocus) {
    const w = wantFocus.pick(box)
    if (w || Date.now() > wantFocus.until) wantFocus = null
    if (w) return w.focus({ preventScroll: true })
  }
  if (!k) return
  let el = k.startsWith('#') ? document.getElementById(k.slice(1)) : [...box.querySelectorAll('[data-fk]')].find(x => x.dataset.fk === k)
  // (A drive tab gone, its drive pulled out: the tab picked now.)
  if (!el && k.startsWith('dtab-')) el = box.querySelector('.dtab.on')
  if (el && el !== document.activeElement) el.focus({ preventScroll: true })
}
const band = (id, data, paint) => {
  const k = JSON.stringify(data)
  if (last[id] === k) return
  last[id] = k
  paint()
}
let lastTab = ''
const draw = () => {
  const theme = V.theme || 'auto'
  if (document.documentElement.dataset.theme !== theme) document.documentElement.dataset.theme = theme
  band('head', [V.head, V.v], drawHead)
  band('limits', V.limits ?? [], drawLimits)
  band('crew', [V.rows, V.recap, V.project, V.projectOlder, V.git, V.others, V.disk], drawCrew)
  band('touched', V.touched, drawTouched)
  const body = $('body')
  const fresh = V.tab !== lastTab
  lastTab = V.tab
  if (fresh) {
    stuck = true
    opened.clear()
    bodyMode = ''
  }
  drawBody()
  drawTabs()
  drawTools()
  if (fresh) body.scrollTop = V.tab === 'activity' ? body.scrollHeight : 0
}
// A filter picked or cleared: kept for next time, and the log drawn again with it.
const askProject = () => send({ project: filt.who.startsWith('p:') ? filt.who.slice(2) : '' })
const setFilter = f => {
  const was = filt.who
  Object.assign(filt, f)
  if (filt.who !== was && (filt.who.startsWith('p:') || was.startsWith('p:'))) askProject()
  store.set('crew.filter', filtered() ? JSON.stringify(filt) : null)
  if (bodyMode === 'activity') renderLog()
  drawTools()
  if (following()) $('body').scrollTop = $('body').scrollHeight
}

// Presses
document.addEventListener('click', ev => {
  // "Load older": the focus goes to the first chat it shows (when the view brings them).
  const more = ev.target.closest?.('[data-fk^="fmore-"]')
  if (more) {
    const box = $('crew')
    const before = new Set([...box.querySelectorAll('[data-card]')].map(x => x.dataset.card))
    wantFocus = { until: Date.now() + 10_000, pick: b => { const row = [...b.querySelectorAll('[data-card]')].find(x => !before.has(x.dataset.card)); return row ? row.querySelector('[data-fk]') ?? row : null } }
  }
  const sec = ev.target.closest?.('.secret')
  if (sec) {
    ev.stopPropagation()
    return showSecret(Number(sec.dataset.sec))
  }
  // A log line: opened whole, or folded again (not when you were selecting its words).
  const ln = ev.target.closest('.ln')
  if (ln && !ev.target.closest('button') && !String(window.getSelection?.() ?? '')) {
    const k = ln.dataset.line
    const cut = ln.querySelector('.cut')
    if (opened.has(k) || ln.classList.contains('can') || (cut && cut.scrollWidth > cut.clientWidth + 1)) {
      opened.has(k) ? opened.delete(k) : opened.add(k)
      // All of it comes from the mod (an action's diff or output, a thought whole), asked for the first time.
      if (opened.has(k) && lineOf(k)?.more && !wholeOf.has(k)) send({ open: k })
      redrawLine(k)
      drawTabs()
    }
    return
  }
  // A card: opened to show its cut words, or folded again (not its buttons, nor when you were selecting words).
  const cd = ev.target.closest('[data-card]')
  if (cd && !ev.target.closest('button') && !String(window.getSelection?.() ?? '')) {
    const k = cd.dataset.card
    if (cd.classList.contains('can')) {
      if (openCards.has(k)) openCards.delete(k)
      else openCards.add(k), openCuts.set(k, cutOf(cd))
      drawCrew()
    }
    return
  }
  const b = ev.target.closest('button')
  if (!b) return
  if (b.dataset.flag) return void b.classList.toggle('tipon')
  if (b.dataset.pfold !== undefined) {
    store.set(`crew.fold.op.${b.dataset.pfold}`, pShut(b.dataset.pfold, b.dataset.pfin === '1') ? 'open' : 'shut')
    return drawCrew()
  }
  if (b.dataset.fold !== undefined) {
    store.set(`crew.fold.${b.dataset.fold}`, foldOpen(b.dataset.fold) ? null : 'open')
    // (Disk watch opened: a sample now, if the last is over a minute old.)
    if (b.dataset.fold === 'disk' && foldOpen('disk')) {
      diskLooked()
      if (V.disk?.now) send({ id: V.disk.now })
      lookDisk()
    }
    return drawCrew()
  }
  // A drive picked in Disk watch's switcher: remembered in this browser.
  if (b.dataset.dtab !== undefined) {
    store.set(DPICK, b.dataset.dtab)
    return drawCrew()
  }
  if (b.dataset.act) send({ id: b.dataset.act })
  else if (b.dataset.asked || b.dataset.reply) {
    if (b.dataset.asked) store.set(`crew.asked.${b.dataset.asked}`, store.get(`crew.asked.${b.dataset.asked}`) === 'open' ? null : 'open')
    else openReplies.has(b.dataset.reply) ? openReplies.delete(b.dataset.reply) : openReplies.add(b.dataset.reply)
    last.body = ''
    drawBody()
  }
  else if (b.dataset.scroll) {
    const body = $('body')
    const page = Math.max(19, body.clientHeight - 38)
    if (b.dataset.scroll === 'end' && (V?.tab === 'activity' || bodyMode === 'details')) {
      const was = [...opened]
      opened.clear()
      for (const k of was) redrawLine(k)
      stuck = true
      drawTabs()
      body.scrollTop = body.scrollHeight
    } else if (b.dataset.scroll === 'end') body.scrollTop = 0
    else body.scrollBy({ top: b.dataset.scroll === 'up' ? -page : page })
  } else if (b.dataset.budget) {
    // Set: the dollars typed, over $0 (anything else keeps the budget and says so); Clear: no budget.
    const box = $('budget')
    const note = t => { const el = document.getElementById('bnote'); if (el) el.textContent = t }
    if (b.dataset.budget === 'clear') {
      box.value = ''
      note('')
      send({ set: { budget: 0 } })
    } else if (!(Number(box.value) > 0) || !box.value.trim()) note(' · Enter an amount over $0')
    else {
      note('')
      send({ set: { budget: Number(box.value) } })
    }
  } else if (b.dataset.older) askOlder()
  else if (b.dataset.dolder) {
    keepFrom = $('body').scrollHeight - $('body').scrollTop
    send({ detailOlder: true })
  }
  else if (b.dataset.clear) setFilter({ who: '', kind: '' })
})
document.addEventListener('change', ev => {
  // (The list keeps the focus: the panel redraws around it.)
  if (ev.target.id === 'editor') send({ set: { editor: ev.target.value } })
  else if (ev.target.id === 'autosave') send({ set: { autoSave: ev.target.value === 'task' } })
  else if (ev.target.id === 'myName') send({ set: { myName: ev.target.value } })
  else if (ev.target.id === 'fWho') setFilter({ who: ev.target.value })
  else if (ev.target.id === 'fKind') setFilter({ kind: ev.target.value })
})
// A cut line never scrolls sideways (as when a masked value past its … takes the focus): it starts at its start.
document.addEventListener('scroll', ev => ev.target?.classList?.contains('cut') && ev.target.scrollLeft && (ev.target.scrollLeft = 0), true)
document.addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList?.contains('secret')) return void (ev.preventDefault(), showSecret(Number(ev.target.dataset.sec)))
  if (ev.key === 'Escape' && !$('copybox').hidden) return void ($('copybox').hidden = true)
  if (ev.target.id === 'budget' && ev.type === 'keydown' && document.getElementById('bnote')?.textContent && ev.key !== 'Enter') document.getElementById('bnote').textContent = ''
  if (ev.target.id === 'budget' && ev.key === 'Enter') document.querySelector('[data-budget="set"]')?.click()
  // The theme's radios: the arrow keys move the choice (and the focus) along.
  if (ev.target.classList?.contains('radio') && /^Arrow(Left|Right|Up|Down)$/.test(ev.key)) {
    ev.preventDefault()
    const all = [...ev.target.parentElement.querySelectorAll('.radio')]
    const to = all[(all.indexOf(ev.target) + (/Left|Up/.test(ev.key) ? all.length - 1 : 1)) % all.length]
    to.focus()
    to.click()
  }
})
let typing
$('search').addEventListener('input', ev => {
  clearTimeout(typing)
  typing = setTimeout(() => send({ search: ev.target.value }), 150)
})
$('search').addEventListener('keydown', ev => {
  if (ev.key === 'Enter') send({ search: ev.target.value, next: true })
})

// The drag line: the top's height, kept for next time; a double-click gives it back to the Claudes.
const topEl = $("top")
const grip = $('grip')
const setTop = px => {
  if (px === null) {
    topEl.classList.remove('sized')
    topEl.style.height = ''
  } else {
    topEl.classList.add('sized')
    topEl.style.height = `${px}px`
  }
}
const saved = Number(store.get('crew.topH'))
if (saved > 0) setTop(saved)
// Dragging: no page words selected on the way (a selection made before is let go).
const dragging = (on, kind) => {
  document.documentElement.classList.toggle('dragging', on)
  document.documentElement.classList.toggle(kind, on)
  if (on) window.getSelection?.()?.removeAllRanges?.()
}
grip.addEventListener('pointerdown', ev => {
  ev.preventDefault()
  grip.setPointerCapture(ev.pointerId)
  grip.classList.add('drag')
  dragging(true, 'rows')
  const y0 = ev.clientY
  const h0 = topEl.getBoundingClientRect().height
  const move = e => {
    const max = document.getElementById('app').clientHeight - 24 - 120
    setTop(Math.round(Math.max(60, Math.min(max, h0 + e.clientY - y0))))
  }
  const up = () => {
    grip.classList.remove('drag')
    dragging(false, 'rows')
    grip.removeEventListener('pointermove', move)
    grip.removeEventListener('pointerup', up)
    grip.removeEventListener('pointercancel', up)
    store.set('crew.topH', String(Math.round(topEl.getBoundingClientRect().height)))
  }
  grip.addEventListener('pointermove', move)
  grip.addEventListener('pointerup', up)
  grip.addEventListener('pointercancel', up)
})
grip.addEventListener('dblclick', () => {
  setTop(null)
  store.set('crew.topH', null)
})

// The view, live from the mod
const events = new EventSource('events')
let asked = false
events.onmessage = ev => {
  try {
    V = JSON.parse(ev.data)
  } catch {
    return
  }
  $('gone').hidden = true
  if (!asked && filt.who.startsWith('p:')) askProject()
  asked = true
  draw()
}
// The mod's answers to what this page asked: all of an opened line, or older lines.
events.addEventListener('reply', ev => {
  let x
  try {
    x = JSON.parse(ev.data)
  } catch {
    return
  }
  if (x.open && lineOf(x.open.key)) {
    wholeOf.set(x.open.key, { text: x.open.text || lineOf(x.open.key).text, act: x.open.act || '' })
    if (opened.has(x.open.key)) redrawLine(x.open.key)
  }
  if (x.older) addOlder(x.older)
})
// The whole log as Markdown, from the mod: copied, or saved as a file.
const showText = text => {
  const box = $('copybox')
  box.querySelector('textarea').value = text
  box.hidden = false
  box.querySelector('textarea').select()
}
events.addEventListener('export', ev => {
  let x
  try {
    x = JSON.parse(ev.data)
  } catch {
    return
  }
  if (x.how === 'download') {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([x.text], { type: 'text/markdown' }))
    a.download = x.name || 'claude-crew-log.md'
    document.body.append(a)
    a.click()
    setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000)
  } else
    navigator.clipboard?.writeText(x.text).then(
      () => flash('Log copied as Markdown'),
      () => showText(x.text),
    ) ?? showText(x.text)
})
const flash = text => {
  const f = $('flash')
  f.textContent = text
  f.hidden = false
  clearTimeout(flash.t)
  flash.t = setTimeout(() => (f.hidden = true), 1800)
}
$('copybox').querySelector('button').addEventListener('click', () => ($('copybox').hidden = true))
events.onerror = () => {
  if (events.readyState !== EventSource.OPEN) $('gone').hidden = false
}
// Back after Claude reopened (or the mod reloaded): load the page afresh, in case the mod was updated.
let lost = false
events.addEventListener('error', () => (lost = true))
events.onopen = () => {
  if (lost) location.reload()
  $('gone').hidden = true
}
