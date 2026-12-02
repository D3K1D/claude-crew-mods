// Claude Crew QA: quick checks run in the page (paste into the browser console, or the browser
// pane's javascript tool). Returns a report object; an empty list in each field means no finding.
//   overflowPage   the page scrolls sideways
//   spill          an element pokes out past its card / section (by more than 1 px)
//   clipped        text cut off with no ellipsis (its box hides overflow and is narrower than its text)
//   twice          the same line of text shown twice in one card or opened block
//   faint          text whose contrast against its background is under 3:1
// It looks only at what is drawn (display not none, has a size).
window.__qa = () => {
  const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  const label = el => {
    const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls} "${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)}"`
  }
  const all = [...document.querySelectorAll('body *')].filter(vis)
  const doc = document.documentElement
  const overflowPage = doc.scrollWidth > doc.clientWidth + 1 ? [`page is ${doc.scrollWidth}px wide in ${doc.clientWidth}px`] : []
  // A box that clips (overflow not visible) is a boundary; anything inside reaching past it is spill.
  const spill = []
  for (const el of all) {
    const r = el.getBoundingClientRect()
    let p = el.parentElement
    while (p && p !== document.body) {
      const s = getComputedStyle(p)
      if (s.overflowX !== 'visible' || /card|row|item|box|line/i.test(p.className || '')) break
      p = p.parentElement
    }
    if (!p || p === document.body) continue
    const pr = p.getBoundingClientRect()
    const sp = getComputedStyle(p)
    const out = r.right - pr.right
    // (A scrolling box is allowed to hold wide content.)
    if (out > 1 && !/auto|scroll/.test(sp.overflowX)) spill.push(`${label(el)} ends ${Math.round(out)}px past ${label(p)}`)
  }
  const clipped = []
  for (const el of all) {
    const s = getComputedStyle(el)
    if (s.overflowX === 'visible' || /auto|scroll/.test(s.overflowX)) continue
    if (el.scrollWidth > el.clientWidth + 1 && s.textOverflow !== 'ellipsis' && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
      clipped.push(`${label(el)} text ${el.scrollWidth}px in ${el.clientWidth}px, no ellipsis`)
  }
  // A box that hides sideways overflow holding something wider than itself: the widest text inside is cut.
  for (const el of all) {
    const s = getComputedStyle(el)
    if (!/hidden|clip/.test(s.overflowX) || el.scrollWidth <= el.clientWidth + 1) continue
    const box = el.getBoundingClientRect()
    const cut = [...el.querySelectorAll('*')].filter(x => vis(x) && !x.children.length && (x.textContent || '').trim() && x.getBoundingClientRect().right > box.right + 1 && getComputedStyle(x).textOverflow !== 'ellipsis')
    for (const x of cut.slice(0, 5)) clipped.push(`${label(x)} cut at the edge of ${label(el).slice(0, 50)} (${Math.round(x.getBoundingClientRect().right - box.right)}px hidden)`)
  }
  // The same line twice: in each card / opened block, leaf texts compared.
  const twice = []
  const blocks = document.querySelectorAll('[class*="card"], [class*="open"], [class*="detail"], .row, li, details')
  for (const b of blocks) {
    if (!vis(b)) continue
    const seen = new Map()
    for (const leaf of b.querySelectorAll('*')) {
      if (leaf.children.length || !vis(leaf)) continue
      const t = (leaf.textContent || '').trim().replace(/\s+/g, ' ')
      if (t.length < 8) continue
      if (seen.has(t) && !seen.get(t).contains(leaf) && !leaf.contains(seen.get(t))) twice.push(`"${t.slice(0, 80)}" twice in ${label(b).slice(0, 80)}`)
      else seen.set(t, leaf)
    }
  }
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number)
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const bgOf = el => { for (let p = el; p; p = p.parentElement) { const c = rgb(getComputedStyle(p).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c } return rgb(getComputedStyle(document.body).backgroundColor) }
  const faint = []
  for (const el of all) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) continue
    const s = getComputedStyle(el)
    const fg = rgb(s.color)
    const a = (fg[3] ?? 1) * Number(s.opacity)
    const bg = bgOf(el)
    const mix = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a))
    const [L1, L2] = [lum(mix), lum(bg)].sort((x, y) => y - x)
    const ratio = (L1 + 0.05) / (L2 + 0.05)
    if (ratio < 3) faint.push(`${label(el)} ${ratio.toFixed(2)}:1`)
  }
  const uniq = xs => [...new Set(xs)].slice(0, 40)
  return { width: innerWidth, theme: document.documentElement.dataset.theme || '', overflowPage, spill: uniq(spill), clipped: uniq(clipped), twice: uniq(twice), faint: uniq(faint) }
}
window.__qa()
