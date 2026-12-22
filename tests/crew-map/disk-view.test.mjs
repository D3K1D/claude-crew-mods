// Disk watch's view (the design approved 2026-12-22): folded, one mark per drive and the last 5-minute reading;
// opened, a switcher (a tab per drive, arrows move, its busy %), the picked drive's box (live, what it is, health,
// its last hour), Claude's programs by name with the chat that started each, the log. States: live, its first
// seconds, live not available. The picked drive is remembered in the browser; one pulled out falls back to the
// system drive. And the programs' order holds still unless one moves a lot. Pretend drives and chats only.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import vm from 'node:vm'
import { build } from 'esbuild'

let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }
const here = fileURLToPath(new URL('.', import.meta.url))
const APP = join(here, '..', '..', 'crew-map', 'web', 'app.js')
const el = () => ({ innerHTML: '', textContent: '', hidden: false, value: '', style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, querySelector: () => el(), querySelectorAll: () => [], insertAdjacentHTML() {}, remove() {}, contains: () => false, getBoundingClientRect: () => ({ height: 0 }), scrollTop: 0, scrollHeight: 0, clientHeight: 400, clientWidth: 800 })
const els = new Map()
const listeners = {}
const timers = []
const context = {
  document: { getElementById: id => els.get(id) ?? els.set(id, el()).get(id), documentElement: { dataset: {} }, addEventListener: (n, f) => void (listeners[n] = [...(listeners[n] ?? []), f]), querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), activeElement: null, visibilityState: 'visible' },
  window: { getSelection: () => '' },
  localStorage: (() => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k) } })(),
  fetch: async () => ({}),
  EventSource: class { addEventListener() {} },
  ResizeObserver: class { observe() {} },
  CSS: { escape: s => s },
  setInterval: () => 0,
  setTimeout: (f, ms) => (timers.push(ms), 0),
  clearTimeout() {},
  location: { reload() {} },
  navigator: {},
  URL,
  Blob: class {},
  console,
}
vm.createContext(context)
vm.runInContext(`${readFileSync(APP, 'utf8')}\n;globalThis.__page = { diskHtml, fitDisk, store, opened: t => (diskOpenedAt = t) }`, context)
const page = context.__page
page.store.set('crew.fold.disk', 'open')
const text = h => h.replace(/<span class="n">.*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')
const bars = n => Array.from({ length: n }, (_, i) => [Date.now() - (n - 1 - i) * 300_000, 2, i === n - 1 ? 340 : 3])
const drive = (key, name, o = {}) => ({ key, name, system: false, model: `Pretend ${name}`, size: '1 TB', conn: 'SATA', health: 'Healthy', hc: 'ok', wear: '', written: '', temp: '', r: '1', w: '2', heavy: false, bars: bars(12), peakR: '2', peakW: '3', ...o })
const C = drive('kc', 'C:', { system: true, conn: 'NVMe', health: '96%', wear: '4%', written: '58.5 TB', temp: '35 °C' })
const D = drive('kd', 'D:', { heavy: true, w: '340', peakW: '340' })
const E = drive('ke', 'E:', { conn: 'USB', health: undefined, hc: undefined })
const live = (drives, o = {}) => ({ at: Date.now(), every: 2500, drives: drives.map((d, i) => ({ key: d.key, name: d.name, busy: [9, 98, 0][i] ?? 0, r: '6', w: ['18', '342', '0'][i] ?? '0' })), claude: { r: '168', w: '161' }, progs: [{ name: 'Robocopy.exe', n: 4, r: '166', w: '160', who: 'backup-sync', hue: 'h3', nested: true }, { name: 'node.exe', n: 2, r: '1.2', w: '0.8', who: 'Claude', hue: 'h0' }], ...o })
const payload = (drives, o = {}) => ({ first: false, win: true, procs: true, drives, sum: { r: '120', w: '359' }, heavyAt: 100, nextAt: Date.now() + 120_000, writers5: [{ name: 'node.exe', n: 1, w: '20' }], claude5: '20', log: [], now: 'a1', look: 'a2', live: live(drives), ...o })

try {
  // ── Folded ──
  page.store.set('crew.fold.disk', null)
  let h = page.diskHtml(payload([C, D, E]))
  check('folded: ▸, Disk watch, a mark per drive with its health (% green, ⚠ amber when writing heavily, none unknown), R and W', /▸/.test(h) && /Disk watch/.test(text(h)) && /<span class="green">96%<\/span>/.test(h) && /data-p="1"><span class="cut amber b">D:<\/span><span class="amber b">⚠<\/span>/.test(h) && /E:<\/span><\/span>/.test(h) && /R 120 · W 359 MB\/s/.test(text(h)), text(h))
  check('...heavy writing: the fold solid amber, W amber bold', /class="dfold heavy"/.test(h) && /amber b">359</.test(h))
  check('...nothing live while folded (no tabs, no box)', !/data-dtab|dbox/.test(h))
  check('...the fold row a button with aria-expanded, by keyboard', /<button class="dhead"[^>]*aria-expanded="false"/.test(h))
  h = page.diskHtml(payload([C, { ...D, heavy: false, health: 'Healthy' }, { ...E, health: 'Warning', hc: 'warn' }, { ...E, key: 'kf', name: 'F:', health: 'Failing', hc: 'bad' }]))
  check('folded: Healthy as ✓, Warning amber, Failing red', /green">✓</.test(h) && /amber b">Warning</.test(h) && /red b">Failing</.test(h), h.slice(0, 900))
  const nine = Array.from({ length: 9 }, (_, i) => drive(`k${i}`, String.fromCharCode(67 + i) + ':', { system: i === 0 }))
  h = page.diskHtml(payload(nine, { live: live(nine) }))
  check('9 drives folded: a mark for each (fitDisk shows as many as fit), the warning and heavy ones marked to go last', (h.match(/class="dmk"/g) ?? []).length === 9 && (h.match(/data-p="1"/g) ?? []).length === 0 && /class="dim fix dmore"/.test(h))
  h = page.diskHtml(payload([C, D, E], { sum: undefined, first: true }))
  check('folded before any reading: R … · W … MB/s', /R … · W …<\/span>.*<span class="dunit"> MB\/s/.test(h))

  // ── N7: the folded row fitted to its width, every health word, 1, 3 and 9 drives, at 450 and 690 ──
  // A width model of the row as the browser draws it (13 px monospace ≈ 7.8 px a character; 11.5 px ≈ 6.9), the row's
  // fixed parts (padding, ▸, the icon, "Disk", gaps) and the right side (speeds, " MB/s", "show").
  const CH = 7.8, SM = 6.9
  const fake = (h, width, narrow) => {
    const marks = [...h.matchAll(/<span class="dmk" data-p="(\d)">(.*?)<\/span><\/span>/g)].map(m => ({ hidden: false, dataset: { p: m[1] }, text: text(m[2] + '</span>') }))
    const more = { textContent: '' }
    const cls = new Set()
    const left = 20 + 16 + 8 + 16 + 8 + (narrow ? 4 : 10) * CH + 8 + 6
    const sum = text(h.match(/<span class="fix small">(.*?)<span class="dim dunit">/)?.[1] ?? 'R … · W …')
    const used = () => (marks.filter(m => !m.hidden).map(m => m.text.length * CH + 4 * 0).reduce((a, b) => a + b, 0) + Math.max(0, marks.filter(m => !m.hidden).length - 1 + (more.textContent ? 1 : 0)) * (narrow ? 10 : 14) + more.textContent.length * CH)
    const room = () => width - left - 8 - (sum.length + (cls.has('nounit') ? 0 : 5)) * SM - (cls.has('noshow') ? 0 : 8 + 4 * SM)
    const box = { querySelectorAll: () => marks, querySelector: () => more, get scrollWidth() { return used() }, get clientWidth() { return room() } }
    const head = { classList: { remove: (...a) => a.forEach(x => cls.delete(x)), add: x => cls.add(x), contains: x => cls.has(x) }, querySelector: () => box, scrollWidth: 0, clientWidth: 0 }
    context.innerWidth = narrow ? 450 : 690
    page.fitDisk(head)
    return { shown: marks.filter(m => !m.hidden).map(m => m.text), more: more.textContent, fits: used() <= room(), cls: [...cls] }
  }
  const words = [['96%', 'ok'], ['Healthy', 'ok'], ['Warning', 'warn'], ['Failing', 'bad'], [undefined, undefined]]
  const bad = []
  for (const n of [1, 3, 9])
    for (const [word, hc] of words)
      for (const [width, narrow] of [[450, true], [690, false]]) {
        const ds = Array.from({ length: n }, (_, i) => drive(`k${i}`, String.fromCharCode(67 + i) + ':', { system: i === 0, health: i === n - 1 ? word : '96%', hc: i === n - 1 ? hc : 'ok' }))
        page.store.set('crew.fold.disk', null)
        const r = fake(page.diskHtml(payload(ds, { sum: { r: '1200', w: '3590' } })), width, narrow)
        const wordShown = !word || hc === 'ok' || r.shown.some(t => t.includes(word))
        if (!r.fits || !wordShown || (r.more && Number(r.more.slice(1)) + r.shown.length !== n)) bad.push(`${n} drives, ${word}, ${width}: ${JSON.stringify(r)}`)
      }
  check('every health word with 1, 3 and 9 drives, at 450 and 690, full-size speeds: nothing clips, Warning and Failing always shown, +N true', !bad.length, bad.join(' | '))
  {
    const ds = [drive('k0', 'C:', { system: true, health: 'Warning', hc: 'warn' }), drive('k1', 'D:', { health: 'Failing', hc: 'bad' }), drive('k2', 'E:', { health: 'Failing', hc: 'bad' })]
    const r = fake(page.diskHtml(payload(ds, { sum: { r: '1200', w: '3590' } })), 450, true)
    check('...three drives all Warning or Failing at 450: " MB/s" and "show" give way before any of them', r.fits && r.cls.includes('nounit') && r.shown.length >= 2, JSON.stringify(r))
    const ok = fake(page.diskHtml(payload([C, D, E])), 690, false)
    check('...room enough (690, 3 drives): all marks, the unit and "show" kept', ok.shown.length === 3 && !ok.cls.length && !ok.more, JSON.stringify(ok))
    const nine = fake(page.diskHtml(payload(Array.from({ length: 9 }, (_, i) => drive(`k${i}`, String.fromCharCode(67 + i) + ':', { system: i === 0, ...(i === 7 ? { health: 'Warning', hc: 'warn' } : {}) })))), 450, true)
    check('...9 drives at 450, the 8th Warning: at most 2 marks, the Warning one among them, +7', nine.shown.length <= 2 && nine.shown.some(t => /Warning/.test(t)) && nine.more === `+${9 - nine.shown.length}`, JSON.stringify(nine))
  }

  // ── Opened, live ──
  page.store.set('crew.fold.disk', 'open')
  page.opened(Date.now() - 60_000)
  h = page.diskHtml(payload([C, D, E]))
  check('opened: a tablist of the drives, the system drive picked (aria-selected, tabindex 0; the others -1)', /role="tablist" aria-label="Drives"/.test(h) && /aria-selected="true" tabindex="0" data-dtab="kc"/.test(h) && (h.match(/tabindex="-1"/g) ?? []).length === 2, h.slice(h.indexOf('dtabs'), h.indexOf('dtabs') + 400))
  check('...each tab its live busy % (bold from 10%), the heavy one with ⚠ and amber', /data-dtab="kc"[^>]*>.*?<span class="dtb">9%<\/span>/.test(h) && /dtab heavy"[^>]*data-dtab="kd"[^>]*><b class="amber">⚠<\/b><span class="cut">D:<\/span><span class="dtb hot">98%</.test(h))
  check('...the tab tip: model · size · connection · health', /title="Pretend C: · 1 TB · NVMe · 96%"/.test(h))
  check('...the picked drive\'s box: ● Live, Busy bar and %, Read and Write in fixed widths', /<span class="dli live" title="Live">●<\/span><span class="dim">Busy<\/span><span class="dbb"><span style="width:9%"/.test(h) && /<b class="dnum4">9%<\/b>/.test(h) && /<b class="dnum">6 MB\/s<\/b>/.test(h) && /<b class="dnum">18 MB\/s<\/b>/.test(h))
  check('...then model, size, a connection chip and only the values it has', /<b class="cut">Pretend C:<\/b><span class="dim fix">1 TB<\/span><span class="dchip">NVMe<\/span>/.test(h) && /Health<\/span><span class="green b">96%/.test(h) && /Wear<\/span><span class="">4%/.test(h) && /Written/.test(h) && /Temp/.test(h))
  check('...its last hour: two graphs of 12 bars, peaks, 60 min ago … now', (h.match(/class="dbar[ "]/g) ?? []).length === 24 && /peak 2/.test(h) && /60 min ago/.test(h))
  check('...Claude\'s row: ●, its sprite, Read and Write column heads, its totals', /dcol faint"><span class="grow"><\/span><span class="dc">Read<\/span><span class="dc">Write<\/span>/.test(h) && /dcr"><span class="dli live"[^>]*>●<\/span><svg[^>]*>.*?<\/svg><b class="grow">Claude<\/b><b class="dc">168 MB\/s<\/b><b class="dc">161 MB\/s<\/b>/.test(h))
  check('...its programs: name, copies (×4), the chat\'s sprite, a bubble for a nested chat, its name (wide only)', /<span class="cut">Robocopy\.exe<\/span><span class="dim fix">×4<\/span>/.test(h) && /class="bub"/.test(h) && /<span class="dim cut w">backup-sync<\/span>/.test(h) && /<span class="cut">node\.exe<\/span><span class="dim fix">×2<\/span>/.test(h))
  check('...program names only: nothing of a command line in the payload the page draws', !/--|\\\\|\//.test(JSON.stringify(payload([C]).live.progs)))
  page.store.set('crew.disk.pick', 'kd')
  h = page.diskHtml(payload([C, D, E]))
  check('a drive picked (kept in this browser): its tab selected, its box; heavy: bar and Write amber', /aria-selected="true" tabindex="0" data-dtab="kd"/.test(h) && /<span style="width:98%" class="amber">/.test(h) && /dnum amber">342 MB\/s/.test(h))
  h = page.diskHtml(payload([C, E], { live: live([C, E]) }))
  check('the picked drive pulled out: the system drive instead (the pick kept for when it is back)', /aria-selected="true" tabindex="0" data-dtab="kc"/.test(h) && !/data-dtab="kd"/.test(h) && page.store.get('crew.disk.pick') === 'kd')
  h = page.diskHtml(payload([C, D, E], { live: live([C, E]) }))
  check('...pulled out but still in the last 5-minute reading: gone from the tabs all the same', !/data-dtab="kd"/.test(h))
  const G = { key: 'kg', name: 'G:' }
  h = page.diskHtml(payload([C, D, E], { live: { ...live([C, D, E]), drives: [...live([C, D, E]).drives, { ...G, busy: 3, r: '1', w: '0' }] } }))
  check('a drive plugged in since the last 5-minute reading: its tab at once', /data-dtab="kg"/.test(h))
  h = page.diskHtml(payload([C]))
  check('one drive: no switcher, its name in the box', !/role="tablist"/.test(h) && /<b class="fix">C:<\/b>/.test(h))
  h = page.diskHtml(payload([C, D, E], { live: { ...live([C, D, E]), claude: { r: '0', w: '0' }, drives: [C, D, E].map(d => ({ key: d.key, name: d.name, busy: 0, r: '0', w: '0' })), progs: [] } }))
  check('quiet: 0s and no program rows', /dnum4">0%/.test(h) && /dnum">0 MB\/s/.test(h) && !/class="dpr"/.test(h))

  // ── First seconds and live not available ──
  page.store.set('crew.disk.pick', null)
  page.opened(0)
  h = page.diskHtml(payload([C, D, E], { live: undefined }))
  check('first seconds: ○ (tip Live), Busy …, Read …, Write …, tabs …, Claude …', /<span class="dli first" title="Live">○<\/span>/.test(h) && /dnum4 faint">…/.test(h) && /dnum faint">…</.test(h) && /<span class="dtb">…<\/span>/.test(h) && /dc faint">…</.test(h))
  page.opened(Date.now() - 11_000)
  h = page.diskHtml(payload([C, D, E], { live: undefined }))
  check('live not available after 10 s: ◷ (tip Last 5 minutes), no Busy, the last 5-minute numbers in grey', /<span class="dli na" title="Last 5 minutes">◷<\/span>/.test(h) && !/>Busy</.test(h) && /dnum dim">1 MB\/s/.test(h) && /dnum dim">2 MB\/s/.test(h))
  check('...tabs show no busy %; Claude\'s row the last 5-minute writers (grey)', !/<span class="dtb[^"]*">\d/.test(h) && /dc dim">20 MB\/s/.test(h) && /<span class="cut">node\.exe<\/span>/.test(h))
  check('...a redraw is set for the 10 s mark (so ○ turns ◷ unasked)', context.__page && timers.includes(10_200))

  // ── N6, N8: the amber bars only on the drive writing heavily; one reading, no peak and "Next reading in" ──
  page.opened(Date.now() - 60_000)
  page.store.set('crew.disk.pick', 'kc')
  h = page.diskHtml(payload([{ ...C, bars: bars(12) }, D, E]))
  check('N6: a drive not writing heavily: no amber bar, even at 340 MB/s in its last hour', !/dbar heavy/.test(h))
  page.store.set('crew.disk.pick', 'kd')
  h = page.diskHtml(payload([C, D, E]))
  check('...the drive writing heavily: its bar amber', /dbar heavy/.test(h))
  h = page.diskHtml(payload([{ ...C, bars: bars(1), peakR: '2', peakW: '3' }]))
  check('N8: one reading: its bar, no "peak", and "Next reading in 2 min"', (h.match(/class="dbar"/g) ?? []).length === 2 && !/peak/.test(h) && (h.match(/Next reading in 2 min/g) ?? []).length === 2, h.slice(h.indexOf('dgraphs'), h.indexOf('dgraphs') + 300))
  h = page.diskHtml(payload([{ ...C, bars: bars(2) }]))
  check('...two readings: the peak shows, no "Next reading" line', /peak/.test(h) && !/Next reading/.test(h))

  // ── The log ──
  h = page.diskHtml(payload([C, D, E], { log: [{ time: '12:05', t: 'D: 340 MB/s · Robocopy', heavy: true }, { time: '09:00', t: 'C: 96% · wear 4%' }, { time: '09:00', t: 'Watching C:, D:, E:' }] }))
  check('the log: heavy writing ⚠ amber bold then the program dim; health and first lines dim', /<b class="amber fix">⚠ D: 340 MB\/s<\/b><span class="dim cut"> · Robocopy<\/span>/.test(h) && /<span class="dim cut">C: 96% · wear 4%<\/span>/.test(h) && /Watching C:, D:, E:/.test(h))
  h = page.diskHtml(payload([C, D, E]))
  check('...no log lines: no Log title', !/>Log</.test(h))

  // ── Keyboard: arrows move between tabs ──
  const tabs = [0, 1, 2].map(i => ({ dataset: { dtab: `k${i}` }, focus() { context.document.activeElement = this } }))
  const parent = { querySelectorAll: () => tabs }
  for (const t of tabs) { t.parentElement = parent; t.closest = () => t }
  const key = (t, k) => { let stopped = false; for (const f of (listeners.keydown ?? []).filter(f => String(f).includes('data-dtab'))) f({ key: k, target: t, preventDefault: () => (stopped = true) }); return stopped }
  check('arrow right moves focus to the next tab; left from the first wraps to the last; Home and End', key(tabs[0], 'ArrowRight') && context.document.activeElement === tabs[1] && key(tabs[0], 'ArrowLeft') && context.document.activeElement === tabs[2] && key(tabs[2], 'Home') && context.document.activeElement === tabs[0] && key(tabs[0], 'End') && context.document.activeElement === tabs[2])
  check('...other keys left alone (Enter and Space press the tab as a button does)', !key(tabs[0], 'Enter') && !key(tabs[0], ' '))

  // ── The programs' order holds still ──
  const outFile = join(here, '..', '.build', 'disk-view-unit.mjs')
  await build({ stdin: { contents: "export { steadyOrder, capMbs } from './web'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' }, outfile: outFile, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning' })
  const W = await import(`file://${outFile.replace(/\\/g, '/')}`)
  // N9: capped as shown. The drives as shown add up to 119.2 (113 + 6 + 0.2); Claude's 119.6 would show as 120.
  check('N9: Claude\'s total never shows above all the drives as shown: 119.6 against 119.2 shows 119', W.capMbs(119.6, 113 + 6 + 0.2) === '119' && W.capMbs(118.4, 119.2) === '118' && W.capMbs(9.96, 9.9) === '9.9' && W.capMbs(3, 2.95) === '2.9' && W.capMbs(0.04, 0) === '0')
  check('...under the cap, as before (one decimal under 10)', W.capMbs(5.04, 119.2) === '5' && W.capMbs(5.06, 119.2) === '5.1' && W.capMbs(160.4, 358.5) === '160')
  const P = (k, rate) => ({ key: k, rate })
  let o = W.steadyOrder([P('a', 10), P('b', 8), P('c', 1)])
  check('programs: busiest first at the start', o.map(x => x.key).join() === 'a,b,c')
  o = W.steadyOrder([P('a', 8), P('b', 10), P('c', 1)])
  check('...a small move keeps the order', o.map(x => x.key).join() === 'a,b,c')
  o = W.steadyOrder([P('a', 3), P('b', 10), P('c', 1)])
  check('...a big move (more than twice) changes it', o.map(x => x.key).join() === 'b,a,c')
  o = W.steadyOrder([P('a', 1), P('b', 1), P('c', 1), P('d', 1), P('e', 1), P('f', 9)])
  check('...at most 5, a new busy one in', o.length === 5 && o.some(x => x.key === 'f'))
} catch (err) {
  check(`no crash: ${String(err?.stack ?? err).slice(0, 400)}`, false)
}
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
