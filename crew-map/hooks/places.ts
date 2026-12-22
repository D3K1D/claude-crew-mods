// ── Places: lists whose active items keep their spot ───────────────────────────────────────────────────
// A chat or project takes a place when Crew first sees it active and keeps it while it stays active: newer
// activity, needing you, or a change between working and waiting moves nothing. A pause between turns (a chat
// idle a few seconds, a lead waiting on its helpers) keeps the place for HOLD_MS. Kept in this module, so every
// page of this Crew shows the same order, and a page reloaded shows it again.

/** How long an item idle keeps its place (pauses between turns never move it). */
export const HOLD_MS = 60_000
/** How long another project stays listed as Finished after its last chat went quiet. */
export const FINISHED_MS = 10 * 60_000

export type Placer = { held: Map<string, { place: number; seen: number }>; next: number }
export const placer = (): Placer => ({ held: new Map(), next: 1 })
/**
 * Each item's place while it holds one. An item active now (`seen`: now, or when it was last active) takes one
 * if it has none: at the top of the others (`atTop`, newest on top) or at their end; several new at once (Crew's
 * first look) in order of their activity, the most recent first. Idle HOLD_MS, it gives its place up (absent,
 * the same). Answers id → place: lower comes first.
 */
export function holdPlaces(p: Placer, items: { id: string; seen?: number; t: number }[], now: number, atTop: boolean): Map<string, number> {
  const fresh = items.filter(x => x.seen !== undefined && now - (x.seen as number) < HOLD_MS && !p.held.has(x.id))
  for (const x of items) {
    const h = p.held.get(x.id)
    if (h && x.seen !== undefined) h.seen = Math.max(h.seen, x.seen)
  }
  // (Newest on top: the least recent placed first, each one above the last. At the end: the most recent first.)
  for (const x of fresh.sort((a, b) => (atTop ? a.t - b.t : b.t - a.t) || (a.id < b.id ? -1 : 1))) p.held.set(x.id, { place: atTop ? -p.next++ : p.next++, seen: x.seen as number })
  for (const [id, h] of p.held) if (now - h.seen >= HOLD_MS) p.held.delete(id)
  return new Map([...p.held].map(([id, h]) => [id, h.place]))
}

/** Each item's time, or the newest under it (for Crew's first look: a chat as recent as its newest kid). */
export function subTimes(items: { id: string; parent?: string; t: number }[]): Map<string, number> {
  const t = new Map(items.map(x => [x.id, x.t]))
  const up = new Map(items.map(x => [x.id, x.parent ?? '']))
  for (const x of items) {
    const seen = new Set([x.id])
    for (let p = up.get(x.id); p && t.has(p) && !seen.has(p); p = up.get(p)) {
      seen.add(p)
      t.set(p, Math.max(t.get(p) ?? 0, x.t))
    }
  }
  return t
}

// ── Other projects ──
/** A chat of another project as its file says now: at work (working, waiting, needing you), and when it went quiet. */
export type ProjChat<F> = { id: string; active: boolean; quietAt: number; f: F }
export type ProjIn<F> = { key: string; root: string; chats: ProjChat<F>[]; t: number }
type Mark<F> = { root: string; hue: number; chats: Map<string, ProjChat<F>>; done: boolean }
export type ProjState<F> = { placer: Placer; marks: Map<string, Mark<F>> }
export const projState = <F>(): ProjState<F> => ({ placer: placer(), marks: new Map() })
/** A project as listed: active (in its place) or Finished (since when), its colour, and the chats it shows. */
export type ProjOut<F> = { key: string; root: string; hue: number; finishedAt?: number; chats: ProjChat<F>[] }
/**
 * Other projects in their places. A project with a chat at work holds its place (a new one joins at the end;
 * Crew's first look orders them by their latest activity). With none at work for HOLD_MS it is Finished: below
 * the active ones, newest finished first, with the chats that were at work before, until FINISHED_MS after its
 * last chat went quiet (by the chats' files, so a Crew opened just after sees it too). At work again, it joins the
 * end of the active ones. Finished only when it truly is: a chat whose file stopped while at work (its app closed
 * mid-turn) makes no claim, and its project just leaves. Each keeps its colour while listed.
 */
export function placeProjects<F>(st: ProjState<F>, ins: ProjIn<F>[], now: number, hueOf: (root: string) => number, hues: number): ProjOut<F>[] {
  const byKey = new Map(ins.map(p => [p.key, p]))
  const quietOf = (chats: Iterable<ProjChat<F>>) => Math.max(0, ...[...chats].map(c => c.quietAt || 0))
  const items = ins.map(p => {
    const active = p.chats.some(c => c.active)
    const quiet = quietOf(p.chats)
    // (Idle: as last active when its last chat went quiet, by the files, so a pause is a pause however rarely
    // Crew looks, and one first seen in a pause is held from then.)
    const seen = active ? now : quiet > 0 ? quiet : undefined
    return { id: p.key, seen, t: p.t }
  })
  // (None of its chats' files left, or none of them in it any more: a chat writes its file every minute, so
  // they are closed or moved, not in a pause. Its place goes now.)
  for (const key of [...st.placer.held.keys()]) if (!byKey.has(key)) st.placer.held.delete(key)
  const places = holdPlaces(st.placer, items, now, false)
  const taken = () => new Set([...st.marks.values()].map(m => m.hue))
  const newMark = (p: ProjIn<F>, chats: ProjChat<F>[]): Mark<F> => {
    const used = taken()
    let h = ((hueOf(p.root) % hues) + hues) % hues
    for (let i = 0; i < hues && used.has(h); i++) h = (h + 1) % hues
    return { root: p.root, hue: h, chats: new Map(chats.map(c => [c.id, c])), done: false }
  }
  const out: ProjOut<F>[] = []
  // Active (or in a pause): in their places.
  for (const [key] of [...places].sort((a, b) => a[1] - b[1])) {
    const p = byKey.get(key)
    let m = st.marks.get(key)
    const active = (p?.chats ?? []).filter(c => c.active)
    if (!m) {
      if (!p) continue
      m = newMark(p, active.length ? active : p.chats.filter(c => c.quietAt && now - c.quietAt < HOLD_MS))
      st.marks.set(key, m)
    } else if (m.done && active.length) {
      // (At work again after it finished: the chats of this stretch.)
      m.chats = new Map(active.map(c => [c.id, c]))
      m.done = false
    }
    for (const c of p?.chats ?? []) if (c.active || m.chats.has(c.id)) m.chats.set(c.id, c)
    // (Its chats at work, and one of them in a pause between turns, for HOLD_MS as the project: a lead between
    // turns stays, and the chats under it stay under it.)
    const paused = (c: ProjChat<F>) => !c.active && m.chats.has(c.id) && !!c.quietAt && now - c.quietAt < HOLD_MS
    out.push({ key, root: m.root, hue: m.hue, chats: active.length ? (p?.chats ?? []).filter(c => c.active || paused(c)) : [...m.chats.values()] })
  }
  // Not at work for HOLD_MS: Finished while that is true and under FINISHED_MS ago.
  for (const p of ins)
    if (!places.has(p.key) && !st.marks.has(p.key)) {
      const recent = p.chats.filter(c => !c.active && c.quietAt && now - c.quietAt < FINISHED_MS)
      if (recent.length) st.marks.set(p.key, newMark(p, recent))
    }
  const finished: ProjOut<F>[] = []
  for (const [key, m] of st.marks) {
    if (places.has(key)) continue
    for (const c of byKey.get(key)?.chats ?? []) if (m.chats.has(c.id)) m.chats.set(c.id, c)
    const at = quietOf(m.chats.values())
    if ([...m.chats.values()].some(c => c.active) || !at || now - at >= FINISHED_MS) {
      st.marks.delete(key)
      continue
    }
    m.done = true
    finished.push({ key, root: m.root, hue: m.hue, finishedAt: at, chats: [...m.chats.values()] })
  }
  return [...out, ...finished.sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0) || (a.key < b.key ? -1 : 1))]
}
