// /model mid-chat: the context bar's window follows the new model at once; the compaction tick shows only once
// the point is read for that window (never the last model's point over the new window), and switching back
// and forth quickly reads it each time. Model names: one parser, dated and old-style ids too.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { build } from 'esbuild'
globalThis.h = (type, props, ...children) => {
  const kids = children.flat(Infinity).filter(c => c != null && c !== false)
  return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: { ...(props || {}), children: kids } }
}
globalThis.__store = new Map()
const el = name => props => ({ type: name, props })
const elements = { Box: el('Box'), Text: el('Text'), Button: el('Button'), Select: el('Select'), Input: el('Input') }
const { register } = await import('../.build/crew-map.mjs')
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'model-name-unit.mjs')
await build({ stdin: { contents: "export { modelName } from './track'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' }, outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning' })
const { modelName } = await import(`file://${out.replace(/\\/g, '/')}`)

const P = 'C:/work/game'
const disk = new Map()
let timers = []
// The engine: the window it measures, and auto-compaction at 80% of it.
let engineWindow = 1_000_000
const usageReads = []
const $ = {
  command: { register: async () => {} },
  ui: { open: async () => {}, resolve: () => elements, toast: async () => {}, invalidate: () => {} },
  clock: { every: (ms, fn) => (timers.push({ ms, fn }), { cancel() { timers = timers.filter(x => x.fn !== fn) } }), after: () => ({ cancel() {} }) },
  fs: {
    read: async p => (disk.has(p) ? disk.get(p) : Promise.reject(new Error('none'))),
    exists: async p => disk.has(p),
    write: async (p, t) => void disk.set(p, t),
    list: async () => [],
  },
  store: { get: async () => undefined, set: async () => {} },
  session: {
    cwd: async () => P,
    id: async () => 'cli-m',
    usage: async a => {
      if (a?.breakdown) usageReads.push(engineWindow)
      return a?.breakdown ? { context: { window: engineWindow, breakdown: { autoCompactThreshold: engineWindow * 0.8, isAutoCompactEnabled: true } }, rateLimits: [] } : { context: { window: engineWindow }, rateLimits: [] }
    },
  },
  env: { get: async n => (n === 'USERPROFILE' ? 'C:/home' : n === 'CLAUDE_CODE_HOST_SESSION_ID' ? 'local_me' : n === 'OS' ? 'Windows_NT' : undefined) },
  state: { get: async () => ({ value: [] }) },
  process: { run: async () => ({ exitCode: 0, stdout: '', stderr: '' }) },
  tool: { check: async () => ({ decision: 'ask' }), call: async () => ({}) },
}
const regs = []
register((ev, m, fn) => { regs.push({ ev, m: fn ? m : {}, fn: fn ?? m }); return { catch() {} } }, {})
const fire = (ev, e, bottom) => {
  const mine = regs.filter(r => r.ev === ev && Object.entries(r.m).every(([k, v]) => e[k] === v))
  const run = i => (i < mine.length ? mine[i].fn($, e, x => run(i + 1, x)) : bottom(e))
  return run(0)
}
const tick = () => new Promise(r => setTimeout(r, 40))
const crew = () => globalThis.__store.get('crew')
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }
// One request of the main Claude on a model, with this much context.
const step = async (model, tokens) => {
  const it = fire('turn.step', { turnId: 'T', index: 0, model, messageCount: 3 }, async function* () { return { usage: { input_tokens: tokens, output_tokens: 10, model } } })
  let r = await it.next()
  while (!r.done) r = await it.next()
  await tick()
}
const measure = async (tokens, window) => {
  engineWindow = window
  await fire('session.measure', { context: { tokens, window, percent: (tokens / window) * 100 }, rateLimits: [], changed: ['context'] }, async () => ({ changed: [] }))
  await tick()
  await tick()
}
// The main card as the chat above (and the website) get it: its context and the compaction tick.
const card = async () => {
  for (const t of timers.filter(x => x.ms === 3000)) await t.fn()
  await tick()
  const self = JSON.parse(disk.get('C:/home/.claude/crew-map/chats/local_me.json') ?? '{}')
  const r = self.card?.rows?.[0] ?? {}
  return { ctx: r.ctx, window: crew().agents.find(a => a.id === 'main')?.ctx?.window, cpt: r.cpt }
}

try {
  await fire('session.start', {}, async () => ({}))
  await tick()
  await fire('turn.start', { text: 'Go', turnId: 'T' }, async () => ({}))
  await step('claude-opus-5-6', 100_000)
  await measure(100_000, 1_000_000)
  let c = await card()
  check('Opus 5.6 at 1M: the tick at 80%', c.window === 1_000_000 && c.cpt === 80, JSON.stringify(c))
  // /model to Haiku 4.5: its first request.
  await step('claude-haiku-4-5-20251001', 120_000)
  c = await card()
  check('switched to Haiku 4.5: the bar against 200k at once, and no tick (not "at 100%") until the point is read', c.window === 200_000 && c.cpt === undefined, JSON.stringify(c))
  await measure(120_000, 200_000)
  c = await card()
  check('...the engine measures it: the tick back, at 80%', c.cpt === 80 && usageReads.at(-1) === 200_000, JSON.stringify(c))
  // On to Sonnet 5.6 (1M): no "at 16%" meanwhile.
  await step('claude-sonnet-5-6', 150_000)
  c = await card()
  check('switched to Sonnet 5.6: against 1M, no tick (not "at 16%")', c.window === 1_000_000 && c.cpt === undefined, JSON.stringify(c))
  await measure(150_000, 1_000_000)
  c = await card()
  check('...measured: 80%', c.cpt === 80, JSON.stringify(c))
  // Back and forth within a minute: each window's point read again (the 5-minute skip is only for the same one).
  const reads = usageReads.length
  await step('claude-haiku-4-5', 50_000)
  await measure(50_000, 200_000)
  await step('claude-sonnet-5-6', 50_000)
  await measure(50_000, 1_000_000)
  c = await card()
  check('A → B → A quickly: the point read for each, the tick at 80%', usageReads.length === reads + 2 && c.cpt === 80, `${usageReads.slice(reads)} ${JSON.stringify(c)}`)
  // The same window measured again soon: not read again.
  await measure(60_000, 1_000_000)
  check('...the same window again soon: no new read', usageReads.length === reads + 2)
} catch (err) {
  fails++
  console.log(`FAIL no crash: ${err?.stack ?? err}`)
}

// Model names (one parser): dated ids, old-style ids, Fable and Mythos each by name.
const names = [
  ['claude-sonnet-4-20250514', 'Sonnet 4'],
  ['claude-opus-4-20250514', 'Opus 4'],
  ['claude-opus-4-1-20250805', 'Opus 4.1'],
  ['claude-sonnet-4-5-20250929', 'Sonnet 4.5'],
  ['claude-haiku-4-5-20251001', 'Haiku 4.5'],
  ['claude-3-5-sonnet-20241022', 'Sonnet 3.5'],
  ['claude-3-haiku-20240307', 'Haiku 3'],
  ['claude-opus-5-6', 'Opus 5.6'],
  ['claude-opus-5-6[1m]', 'Opus 5.6'],
  ['claude-sonnet-5-5', 'Sonnet 5.5'],
  ['claude-fable-5-2', 'Fable 5.2'],
  ['claude-mythos-5-1', 'Mythos 5.1'],
  ['opus', 'Opus'],
  ['gpt-something', ''],
]
for (const [id, want] of names) check(`${id} → ${want || '(not a Claude model: shown as its id)'}`, modelName(id) === want, modelName(id))
console.log(`${fails} failing check(s)`)
process.exit(fails ? 1 : 0)
