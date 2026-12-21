import type { EngineInterface } from 'claude-code'
import type { Crew } from '../types'
import { log, note, oneLine, projectRoot, readCrew, sessionDir, write } from './track'

// ── The instructions check ──────────────────────────────────────────────────────────────────────────
// One marked line in the project's CLAUDE.md asks Claude to say the person's name in every reply. A reply
// to them without it suggests the instructions went stale (a long context, a compaction): the card gets a
// flag, and the chat is reminded (or compacted, then reminded) once it is idle. The setting is per project.

/** The mark that ends Crew's line: only a line with it is ever changed or removed. */
export const NAME_MARK = '<!-- added by Claude Crew: name check -->'
export const nameLine = (name: string) => `Say "${name}" in every reply to me. ${NAME_MARK}`
/** The reminder Crew sends a chat whose reply missed the name. */
export const reminderText = (name: string) => `Please follow CLAUDE.md: say "${name}" in every reply to me.`
/** A name as the line holds it: one line, no quotes or marks that would break it, at most 40 characters. */
export const cleanName = (s: unknown) =>
  oneLine(String(s ?? ''))
    .replace(/["<>`\\]/g, '')
    .trim()
    .slice(0, 40)
    .trim()
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Whether a reply says the name: any case, as a whole word. */
export const saysName = (reply: string, name: string) => !!name && new RegExp(`(?<![\\p{L}\\p{N}_])${escRe(name)}(?![\\p{L}\\p{N}_])`, 'iu').test(reply)

/** The file's text with Crew's line (for this name) in place of any it had, at the end; its line endings kept. */
export const withNameLine = (text: string | undefined, name: string) => {
  const eol = text?.includes('\r\n') ? '\r\n' : '\n'
  const kept = withoutNameLine(text ?? '')
  return `${kept}${kept && !kept.endsWith('\n') ? eol : ''}${nameLine(name)}${eol}`
}
/** The file's text without Crew's line (nothing else changes). */
export const withoutNameLine = (text: string) => text.replace(new RegExp(`^[^\\n]*${escRe(NAME_MARK)}[^\\n]*(\\r?\\n|$)`, 'gm'), '')
export const hasNameLine = (text: string | undefined) => !!text && text.includes(NAME_MARK)

/** The project's CLAUDE.md: at its root (the git repository's top), else the chat's folder. */
export const claudeMdPath = () => `${projectRoot || sessionDir}/CLAUDE.md`
type Setting = { on: boolean; name: string }
const rootKey = () => projectRoot || sessionDir

/** This project's setting, as kept in the store (per project root). */
export async function readNameCheck($: EngineInterface): Promise<Setting> {
  const all = ((await $.store.get('nameCheck').catch(() => undefined)) ?? {}) as Record<string, Partial<Setting>>
  const s = all[rootKey()] ?? {}
  return { on: s.on === true, name: cleanName(s.name) }
}
/** Loads it into the crew (the website's Settings and the check read it there). */
export async function loadNameCheck($: EngineInterface) {
  const s = await readNameCheck($)
  await write?.(d => (d.nameCheck?.on === s.on && d.nameCheck?.name === s.name ? d : { ...d, nameCheck: s }))
}

/**
 * Settings' switch and name box. The file is written only here: on, Crew's line goes in (the file is made
 * with just that line if there is none); a new name, the line changes; off, the line comes out.
 */
export async function setNameCheck($: EngineInterface, patch: { on?: boolean; name?: string }) {
  const was = await readNameCheck($)
  const now: Setting = { on: patch.on ?? was.on, name: patch.name !== undefined ? cleanName(patch.name) : was.name }
  const all = ((await $.store.get('nameCheck').catch(() => undefined)) ?? {}) as Record<string, unknown>
  const { [rootKey()]: _, ...rest } = all
  await $.store.set('nameCheck', Object.fromEntries([...Object.entries(rest), [rootKey(), now]].slice(-40))).catch(() => undefined)
  await write?.(d => ({ ...d, nameCheck: now, ...(now.on ? {} : { nameFlag: undefined }) }))
  const path = claudeMdPath()
  const text = await Promise.resolve()
    .then(() => $.fs.read(path) as Promise<string>)
    .catch(() => undefined)
  const want = now.on && now.name ? withNameLine(text, now.name) : text === undefined ? undefined : withoutNameLine(text)
  if (want === undefined || want === text) return
  await Promise.resolve()
    .then(() => $.fs.write(path, want))
    .catch(err => note(`CLAUDE.md: ${String(err).slice(0, 160)}`))
  mdChanged()
}

/** What the website's viewer shows: the file's lines (Crew's marked), its path, how many lines, when it changed. */
type Md = { path: string; missing: true } | { path: string; missing?: undefined; at: number; lines: { t: string; crew?: true; head?: true }[] }
let mdCache: { at: number; path: string; v: Md } | undefined
/** (Read again at most every 3 seconds: the website asks often.) */
export async function claudeMd($: EngineInterface, list: (dir: string) => Promise<{ name: string; mtimeMs?: number }[]>): Promise<Md> {
  if (mdCache && mdCache.path === claudeMdPath() && Date.now() - mdCache.at < 3000) return mdCache.v
  const v = await readClaudeMd($, list)
  mdCache = { at: Date.now(), path: v.path, v }
  return v
}
/** (After Crew wrote it: read again now.) */
export const mdChanged = () => void (mdCache = undefined)
async function readClaudeMd($: EngineInterface, list: (dir: string) => Promise<{ name: string; mtimeMs?: number }[]>): Promise<Md> {
  const path = claudeMdPath()
  const text = await Promise.resolve()
    .then(() => $.fs.read(path) as Promise<string>)
    .catch(() => undefined)
  if (text === undefined) return { path, missing: true }
  const dir = path.slice(0, path.lastIndexOf('/'))
  const at = (await list(dir)).find(f => f.name === 'CLAUDE.md')?.mtimeMs ?? 0
  const lines = text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n').slice(0, 2000)
  return { path, at, lines: lines.map(t => ({ t: t.slice(0, 2000), ...(t.includes(NAME_MARK) ? { crew: true } : {}), ...(/^#{1,6}\s/.test(t) ? { head: true } : {}) })) }
}

// ── The check, at the end of the main Claude's turn ──
/** After this many actions in a row that Crew's own reminders caused, a miss is only flagged: never a loop. */
const AUTO_MAX = 2
let lastCompact: { before: number; after: number } | undefined
/** (The compaction hook says how it went: messages before and after.) */
export const noteCompact = (before: number, after: number) => void (lastCompact = { before, after })
let acting = false
/** Crew's own compaction runs (its log line says it, with the counts: the compaction hook's own lines are left out). */
let compacting = false
export const nameCompacting = () => compacting

/**
 * A reply to the person (the main Claude's turn ended with words): has it the name? Yes clears the flag.
 * No flags the card, logs it, and (unless Crew's own reminders already caused AUTO_MAX in a row) reminds the
 * chat once it is idle, or compacts it first when its context is over half full or the reply before missed too.
 * A turn Crew's reminder caused that ends with no words (tools only) is left alone.
 */
export async function checkReply($: EngineInterface, answer: string, ctxPct: number) {
  const c = await readCrew?.()
  // (Read from the store: the crew's copy may not be loaded yet at the first turn.)
  const s = await readNameCheck($)
  if (!c || !s.on || !s.name) return
  if (c.nameCheck?.on !== s.on || c.nameCheck?.name !== s.name) await write?.(d => ({ ...d, nameCheck: s }))
  const prev = c.nameFlag
  if (!answer.trim()) {
    if (prev?.ours) await write?.(d => (d.nameFlag ? { ...d, nameFlag: { ...d.nameFlag, ours: false } } : d))
    return
  }
  if (saysName(answer, s.name)) {
    if (prev) await write?.(d => ({ ...d, nameFlag: undefined }))
    return
  }
  const again = !!prev
  const auto = prev?.ours ? (prev.auto ?? 0) : 0
  const act = auto >= AUTO_MAX ? undefined : ctxPct > 50 || again ? 'compact' : 'remind'
  const why: 'twice' | 'full' = again ? 'twice' : 'full'
  await write?.(d => log({ ...d, nameFlag: { at: Date.now(), misses: (prev?.misses ?? 0) + 1, auto, ...(act ? { pending: act } : {}), ...(act === 'compact' ? { why } : {}) } }, 'main', 'info', again ? '⚑ Missed your name again' : '⚑ Missed your name in a reply to you'))
  if (act) $.clock.after(1500, () => void actOn($, 0))
}

/** Sends what is pending (a compaction first, if so), once the session is idle; tries again a few times. */
async function actOn($: EngineInterface, tries: number) {
  if (acting) return
  const c = await readCrew?.()
  const f = c?.nameFlag
  const name = c?.nameCheck?.name
  if (!f?.pending || !name || !c?.nameCheck?.on) return
  acting = true
  try {
    if (f.pending === 'compact') {
      lastCompact = undefined
      compacting = true
      const r = (await Promise.resolve()
        .then(() => $.session.compact())
        .catch(() => 'busy' as const)
        .finally(() => (compacting = false))) as unknown
      if (r === 'busy') {
        // (A turn is running: the person's, most likely. Try again shortly, a few times.)
        if (tries < 5) $.clock.after(10_000, () => void actOn($, tries + 1))
        return
      }
      const skipped = !!(r as { skip?: unknown })?.skip
      const counts = lastCompact ? ` · ${lastCompact.before} → ${lastCompact.after} messages` : ''
      if (!skipped) await write?.(d => log(d, 'main', 'info', `⋯ Compacted: ${f.why === 'twice' ? 'missed twice' : 'context over half full'}${counts}`))
    }
    // Still wanted? (The person may have written meanwhile: then their turn decides.)
    const now = (await readCrew?.())?.nameFlag
    if (!now?.pending) return
    await write?.(d => log({ ...d, nameFlag: d.nameFlag ? { ...d.nameFlag, pending: undefined, did: f.pending === 'compact' ? 'compacted' : 'reminded', ours: true, auto: (d.nameFlag.auto ?? 0) + 1 } : d.nameFlag }, 'main', 'info', `⟳ Reminded: say "${name}" in every reply`))
    await Promise.resolve()
      .then(() => $.prompt.submit({ text: reminderText(name) }))
      .catch(err => note(`name reminder: ${String(err).slice(0, 160)}`))
  } finally {
    acting = false
  }
}

/** The person wrote: whatever Crew had pending waits for their turn's reply, and its count starts over. */
export const personWrote = (c: Crew): Crew => (c.nameFlag ? { ...c, nameFlag: { ...c.nameFlag, pending: undefined, ours: false, auto: 0 } } : c)
