// The pane's reads of the app's chat list: a call that never comes back is given up on after 30 s, so the next read
// runs (and no more than 3 given-up calls are ever left out); the wider read that failed is tried again a minute
// later, not ten. Pretend clock and calls only.
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
const here = fileURLToPath(new URL('.', import.meta.url))
const out = join(here, '..', '.build', 'list-reads-unit.mjs')
await build({
  stdin: { contents: "export { giveUp, listHungNow, wideMark, LIST_GIVE_UP_MS, LIST_HUNG_MAX, WIDE_EVERY_MS, WIDE_RETRY_MS } from './track'\n", resolveDir: join(here, '..', '..', 'crew-map', 'hooks'), loader: 'ts' },
  outfile: out, bundle: true, format: 'esm', platform: 'node', alias: { 'claude-code': join(here, '..', 'stub.mjs') }, tsconfigRaw: {}, logLevel: 'warning',
})
const U = await import(`file://${out.replace(/\\/g, '/')}`)
let fails = 0
const check = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? `  [${extra}]` : ''}`) }

// A pretend clock: timers fire when the test moves time on.
let now = 0
let timers = []
const $ = { clock: { after: (ms, fn) => { const t = { at: now + ms, fn, off: false, cancel: () => void (t.off = true) }; timers.push(t); return t } } }
const tick = async ms => {
  now += ms
  for (const t of timers.filter(t => !t.off && t.at <= now)) { t.off = true; t.fn() }
  timers = timers.filter(t => !t.off)
  for (let i = 0; i < 5; i++) await Promise.resolve()
}
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }
const hung = () => { let res; const p = new Promise(r => (res = r)); return { p, res } }

// ── giveUp ──
check('given up on after 30 s', U.LIST_GIVE_UP_MS === 30_000 && U.LIST_HUNG_MAX === 3)
const quick = U.giveUp($, () => Promise.resolve({ text: 'ok' }))
let got = await quick
check('a call that comes back is answered as it is, its timer stopped', got?.text === 'ok' && timers.every(t => t.off), JSON.stringify(timers))
got = await U.giveUp($, () => Promise.reject(new Error('no')))
check('a call that fails: undefined (a failed read), nothing left out', got === undefined && U.listHungNow() === 0)
got = await U.giveUp($, () => { throw new Error('sync') })
check('...also when it throws at once', got === undefined && U.listHungNow() === 0)

const h1 = hung()
let done1 = 'waiting'
U.giveUp($, () => h1.p).then(v => (done1 = v))
await tick(29_000)
check('a call not back at 29 s: still waited for', done1 === 'waiting')
await tick(1000)
check('...at 30 s: given up on (undefined), so the read ends and the next one may run', done1 === undefined && U.listHungNow() === 1, String(U.listHungNow()))
h1.res({ text: 'late' })
await settle()
check('...when it comes back after all, it is no longer counted, and its answer is dropped (the read already ended)', U.listHungNow() === 0 && done1 === undefined)

// No pile-up: every read starts a call only while fewer than 3 given-up calls are out.
const hs = [hung(), hung(), hung()]
let started = 0
const read = h => U.giveUp($, () => (started++, h.p))
for (const h of hs) { read(h); await tick(30_000) }
check('three calls that never come back: three given up on, one read after another (none at once)', U.listHungNow() === 3 && started === 3, `${U.listHungNow()} ${started}`)
const h4 = hung()
got = await read(h4)
check('...a fourth read starts no call while those three are out (no pile of calls)', got === undefined && started === 3)
hs[0].res({ text: 'late' })
await settle()
let v5 = 'waiting'
read({ p: Promise.resolve({ text: 'fresh' }) }).then(v => (v5 = v))
await settle()
check('...one comes back: the next read runs again', started === 4 && v5?.text === 'fresh', `${started} ${JSON.stringify(v5)}`)
hs[1].res({}); hs[2].res({})
await settle()
check('...all back: none counted', U.listHungNow() === 0)
const noClock = await U.giveUp({}, () => Promise.resolve(5))
check('no clock to hand: the call is simply waited for', noClock === 5)

// ── The wider read's next time ──
const T = 50 * 60_000
check('a wide read that worked: the next one 10 minutes on', T + U.WIDE_EVERY_MS - U.wideMark(T, true) === U.WIDE_EVERY_MS)
check('...one that failed (or came back empty): tried again 1 minute on', U.wideMark(T, false) + U.WIDE_EVERY_MS - T === 60_000 && U.WIDE_RETRY_MS === 60_000)

// ── Where register uses them (the 15 s chat refresh) ──
const reg = readFileSync(join(here, '..', '..', 'crew-map', 'hooks', 'register.tsx'), 'utf8')
check('the list check and every list call go through giveUp', /const may = await giveUp\(\$, \(\) => \$\.tool\.check\(/.test(reg) && /await giveUp\(\$, \(\) => \$\.tool\.call\(\{ tool: LIST_TOOL/.test(reg) && !/Promise\.resolve\(\)\s*\.then\(\(\) => \$\.tool\.(call|check)\(\{ tool: LIST_TOOL/.test(reg))
check('the wide read marks its time by whether it worked', /wideAt = wideMark\(Date\.now\(\), wide !== undefined && listSpan\(wide\)\.rows > 0\)/.test(reg) && /Date\.now\(\) - wideAt >= WIDE_EVERY_MS/.test(reg))
check('one read at a time still (the guard is cleared when the read ends)', /if \(pollingChats\) return/.test(reg) && /pollingChats = false/.test(reg))

console.log(fails ? `${fails} FAILED` : 'all passed')
process.exit(fails ? 1 : 0)
