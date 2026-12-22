// ── What the app's list said of each chat, kept for every Crew ──────────────────────────────────────────────────
// Every Crew that can read the app's chat list writes what it learned there (each chat's title, who started it, its
// folder) to one small shared file, ~/.claude/crew-map/chat-names.json. So a Crew that can't read the list (reading it
// would ask for an approval: auto mode, the terminal; it never asks) still names and groups chats, and one that can
// still knows the chats past the newest it reads. Written only when something in it changed (or, every 10 minutes at
// most, to say a chat is still about), at the version read: another Crew writing first makes the write miss, and it
// is read again and merged. The 600 most recently seen chats are kept.
import type { EngineInterface } from 'claude-code'

export type SavedName = { title: string; parent: string; cwd: string; seen: number }
/** What the file says, by chat id (read every few seconds when it changed). */
export const savedNames = new Map<string, SavedName>()
const NAMES_MAX = 600
/** A chat seen again counts as new news when its entry is this old (so the ones about now are kept). */
const NAMES_FRESH_MS = 3_600_000
/** At most one write a this often that only says chats are still about. */
const NAMES_TOUCH_MS = 600_000
let home = ''
let namesVer: number | undefined
let touchedAt = 0
export const bindNames = (homeDir: string) => void (home = homeDir)
const namesFile = () => `${home}/.claude/crew-map/chat-names.json`
const str = (v: unknown) => (typeof v === 'string' ? v : '')
/** The file's chats, or undefined if it isn't whole (one written now can be read part written). */
export function parseNames(text: string): Map<string, SavedName> | undefined {
  let j: unknown
  try {
    j = JSON.parse(text)
  } catch {
    return undefined
  }
  const chats = j && typeof j === 'object' ? (j as { chats?: unknown }).chats : undefined
  if (!chats || typeof chats !== 'object') return undefined
  const out = new Map<string, SavedName>()
  for (const [id, v] of Object.entries(chats as Record<string, unknown>)) {
    if (!/^local_[\w-]+$/.test(id) || !v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    out.set(id, { title: str(o.t).slice(0, 200), parent: /^local_[\w-]+$/.test(str(o.p)) ? str(o.p) : '', cwd: str(o.c).slice(0, 400), seen: Number(o.s) || 0 })
  }
  return out
}
const textOf = (m: Map<string, SavedName>) => JSON.stringify({ v: 1, chats: Object.fromEntries([...m].map(([id, n]) => [id, { t: n.title, p: n.parent, c: n.cwd, s: n.seen }])) })
async function statOf($: EngineInterface) {
  return Promise.resolve()
    .then(() => $.fs.stat(namesFile()))
    .catch(() => undefined)
}
async function readText($: EngineInterface) {
  return String((await Promise.resolve().then(() => $.fs.read(namesFile()) as Promise<string>).catch(() => '')) ?? '')
}
/** Reads the file again if it changed. True when a name, starter or folder changed. */
export async function readNames($: EngineInterface): Promise<boolean> {
  if (!home) return false
  const st = await statOf($)
  if (!st) return false
  const v = typeof st.version === 'number' ? st.version : undefined
  if (v !== undefined && v === namesVer) return false
  const m = parseNames(await readText($))
  if (!m) return false
  namesVer = v
  let changed = false
  for (const [id, n] of m) {
    const o = savedNames.get(id)
    if (!o || o.title !== n.title || o.parent !== n.parent || o.cwd !== n.cwd) changed = true
    if (!o || n.seen >= o.seen) savedNames.set(id, n)
  }
  while (savedNames.size > NAMES_MAX * 2) savedNames.delete(savedNames.keys().next().value as string)
  return changed
}
/** Saves what a read of the app's list said, when it tells the others anything new. */
export async function saveNames($: EngineInterface, rows: { id: string; title: string; parent: string; cwd: string }[], now = Date.now()) {
  if (!home || !rows.length) return
  const news = rows.filter(r => {
    if (!/^local_[\w-]+$/.test(r.id) || !(r.title || r.parent || r.cwd)) return false
    const o = savedNames.get(r.id)
    return !o || (!!r.title && o.title !== r.title) || (!!r.parent && o.parent !== r.parent) || (!!r.cwd && o.cwd !== r.cwd)
  })
  const stale = rows.filter(r => /^local_[\w-]+$/.test(r.id) && now - (savedNames.get(r.id)?.seen ?? now) > NAMES_FRESH_MS)
  const touch = !news.length && stale.length > 0 && now - touchedAt >= NAMES_TOUCH_MS
  if (!news.length && !touch) return
  const mine = news.length ? [...news, ...stale] : stale
  for (let i = 0; i < 4; i++) {
    const st = await statOf($)
    let base = new Map<string, SavedName>()
    let ifVersion = 0
    if (st) {
      if (typeof st.version !== 'number') return
      const m = parseNames(await readText($))
      // (Part written, by a Crew writing it now: try again.)
      if (!m) continue
      base = m
      ifVersion = st.version
    }
    for (const r of mine) {
      const o = base.get(r.id)
      base.set(r.id, { title: r.title || o?.title || '', parent: r.parent || o?.parent || '', cwd: r.cwd || o?.cwd || '', seen: now })
    }
    const kept = new Map([...base].sort((a, b) => b[1].seen - a[1].seen).slice(0, NAMES_MAX))
    const w = (await Promise.resolve()
      .then(() => $.fs.write(namesFile(), textOf(kept), { ifVersion }))
      .catch(() => undefined)) as { isSet?: boolean; version?: number } | undefined
    if (w?.isSet) {
      namesVer = w.version
      touchedAt = now
      for (const [id, n] of kept) savedNames.set(id, n)
      return
    }
  }
}
